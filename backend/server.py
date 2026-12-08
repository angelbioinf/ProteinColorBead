import asyncio
import logging
import os
import re
import tempfile
import time
from collections import defaultdict, deque
from pathlib import Path
from typing import List, Literal, Optional

from dotenv import load_dotenv
from fastapi import APIRouter, FastAPI, File, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, field_validator
from starlette.middleware.cors import CORSMiddleware

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from msa_core import config  # noqa: E402
from msa_core.parsing import AlignmentError, parse_alignment_file, parse_alignment_text, validate_sequences  # noqa: E402
from msa_core.render import MEDIA_TYPES, RenderError, render_alignment, render_reference_legend  # noqa: E402
from msa_core.samples import SAMPLES, to_fasta  # noqa: E402
from msa_core.symbols import symbol_spec  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("msa")

app = FastAPI(title="ProteinColorBead API", version="3.4.0")
api = APIRouter(prefix="/api")
render_slots = asyncio.Semaphore(config.MAX_CONCURRENT_RENDERS)
parse_slots = asyncio.Semaphore(config.MAX_CONCURRENT_PARSES)
MULTIPART_OVERHEAD = 64 * 1024  # boundary + part headers around the file content


class RateLimiter:
    def __init__(self, limit, window=60.0):
        self.limit, self.window, self.hits = limit, window, defaultdict(deque)

    def check(self, request: Request):
        key = (request.headers.get("x-forwarded-for") or (request.client.host if request.client else "?")).split(",")[0].strip()
        now, q = time.monotonic(), self.hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            raise HTTPException(429, detail={"message": "Too many requests. Please wait a minute and try again.", "errors": []})
        q.append(now)


general_limit = RateLimiter(config.RATE_LIMIT_PER_MINUTE)
export_limit = RateLimiter(config.EXPORT_RATE_LIMIT_PER_MINUTE)


def alignment_error(exc: AlignmentError):
    return HTTPException(422, detail={"message": exc.message, "errors": exc.errors})


class TextUpload(BaseModel):
    text: str = Field(max_length=config.MAX_UPLOAD_BYTES)
    filename: str = "pasted.fasta"
    padding: Literal["auto", "c_terminal", "n_terminal"] = "auto"


class ExportSettings(BaseModel):
    symbol_scale: float = Field(1.0, ge=0.3, le=2.5)
    h_spacing: float = Field(0.95, ge=0.5, le=3.0)
    v_spacing: float = Field(1.0, ge=0.5, le=3.0)
    font_size: float = Field(14.0, ge=3, le=24)
    font_family: str = "DejaVu Sans"
    label_size: float = Field(10.0, ge=3, le=30)
    show_labels: bool = True
    show_numbering: bool = True
    numbering_interval: int = Field(10, ge=1, le=1000)
    numbering_start: int = Field(1, ge=-1_000_000, le=1_000_000)
    background: str = "#FFFFFF"
    transparent: bool = False
    connector_line: Literal["gray", "black", "none"] = "gray"
    hidden_colors: list[Literal["negative", "positive", "sulfur", "polar"]] = Field(default_factory=list, max_length=4)
    cell_inches: float = Field(0.5, ge=0.05, le=1.5)
    fig_width: Optional[float] = Field(None, ge=0.5, le=200)
    fig_height: Optional[float] = Field(None, ge=0.5, le=200)
    layout: Literal["continuous", "wrapped"] = "continuous"
    block_columns: int = Field(60, ge=5, le=1000)
    show_property_track: bool = False
    palette: Literal["original", "pastel", "high_contrast"] = "original"
    color_intensity: float = Field(100, ge=25, le=100)
    color_contrast: float = Field(100, ge=80, le=130)
    include_barcode_legend: bool = False

    @field_validator("font_family")
    @classmethod
    def _font(cls, v):
        if v not in config.FONT_FAMILIES:
            raise ValueError(f"font_family must be one of {config.FONT_FAMILIES}")
        return v

    @field_validator("background")
    @classmethod
    def _bg(cls, v):
        if not re.fullmatch(r"#[0-9A-Fa-f]{6}", v):
            raise ValueError("background must be a hex colour like #FFFFFF")
        return v


class Region(BaseModel):
    row_start: int = Field(ge=0)
    row_end: int = Field(ge=0)
    col_start: int = Field(ge=0)
    col_end: int = Field(ge=0)


class ExportRequest(BaseModel):
    ids: List[str] = Field(min_length=1, max_length=config.MAX_SEQUENCES)
    sequences: List[str] = Field(min_length=1, max_length=config.MAX_SEQUENCES)
    format: Literal["png", "svg", "pdf"] = "png"
    dpi: int = Field(300, ge=50, le=1200)
    region: Optional[Region] = None
    settings: ExportSettings = ExportSettings()


@api.get("/health")
async def health():
    return {"status": "ok"}


@api.get("/symbols")
async def symbols():
    return symbol_spec()


@api.get("/limits")
async def limits():
    return {
        "max_upload_mb": config.MAX_UPLOAD_BYTES / 1024 / 1024,
        "max_sequences": config.MAX_SEQUENCES,
        "max_alignment_length": config.MAX_ALIGNMENT_LENGTH,
        "max_export_cells": config.MAX_EXPORT_CELLS,
        "max_export_megapixels": config.MAX_EXPORT_PIXELS / 1e6,
        "allowed_extensions": sorted(config.ALLOWED_EXTENSIONS),
        "font_families": config.FONT_FAMILIES,
    }


def _too_large():
    mb = config.MAX_UPLOAD_BYTES / (1024 * 1024)
    return {"message": f"File exceeds the {mb:g} MB upload limit.",
            "errors": [f"Maximum accepted size is {mb:g} MB ({config.MAX_UPLOAD_BYTES:,} bytes). Split the alignment or remove sequences."]}


class UploadSizeGuard:
    """Limit the request body of the upload route, independently of the Host header and of Content-Length.

    The route is matched on the raw ASGI path. A declared Content-Length above the limit is rejected before
    any body is read; otherwise the body is counted while it streams in (covers chunked uploads without
    Content-Length) and the request is aborted as soon as the limit is exceeded.
    """

    PATH = "/api/alignment/parse"

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"] != self.PATH:
            return await self.app(scope, receive, send)
        limit = config.MAX_UPLOAD_BYTES + MULTIPART_OVERHEAD
        declared = dict(scope["headers"]).get(b"content-length", b"").decode("latin-1")
        if declared.isdigit() and int(declared) > limit:
            return await JSONResponse(status_code=413, content={"detail": _too_large()})(scope, receive, send)
        received = 0

        async def counted_receive():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > limit:
                    raise HTTPException(413, detail=_too_large())
            return message

        await self.app(scope, counted_receive, send)


app.add_middleware(UploadSizeGuard)


@api.post("/alignment/parse")
async def parse_upload(request: Request, file: UploadFile = File(...),
                       padding: Literal["auto", "c_terminal", "n_terminal"] = "auto"):
    general_limit.check(request)
    filename = os.path.basename(file.filename or "alignment.fasta")
    fd, path = tempfile.mkstemp(prefix="msa_", suffix=".upload", dir=config.UPLOAD_TMP_DIR)
    try:
        size = 0
        with os.fdopen(fd, "wb") as fh:  # stream in chunks: no full in-memory copy of the upload
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > config.MAX_UPLOAD_BYTES:
                    raise HTTPException(413, detail=_too_large())
                fh.write(chunk)
        await file.close()
        async with parse_slots:
            return await run_in_threadpool(parse_alignment_file, path, filename, padding)
    except AlignmentError as exc:
        raise alignment_error(exc)
    except MemoryError:
        raise HTTPException(503, detail={"message": "The server ran out of memory while processing this file. Try a smaller alignment or retry later.", "errors": []})
    finally:
        os.remove(path)


@api.post("/alignment/parse-text")
async def parse_text(request: Request, body: TextUpload):
    general_limit.check(request)
    try:
        async with parse_slots:
            return await run_in_threadpool(parse_alignment_text, body.text, os.path.basename(body.filename), body.padding)
    except AlignmentError as exc:
        raise alignment_error(exc)
    except MemoryError:
        raise HTTPException(503, detail={"message": "The server ran out of memory while processing this alignment.", "errors": []})


def _sample(name):
    if name not in SAMPLES:
        raise HTTPException(404, detail={"message": f"Unknown sample '{name}'.", "errors": []})
    return SAMPLES[name]()


@api.get("/samples/{name}")
async def sample(name: str):
    ids, seqs = _sample(name)
    return {"filename": f"demo_{name}.fasta", "format": "FASTA", "num_sequences": len(seqs),
            "length": len(seqs[0]), "ids": ids, "sequences": seqs,
            "warnings": ["Synthetic demonstration alignment (not real biological data)."]}


@api.get("/samples/{name}/download")
async def sample_download(name: str):
    ids, seqs = _sample(name)
    return Response(to_fasta(ids, seqs), media_type="text/plain",
                    headers={"Content-Disposition": f'attachment; filename="demo_{name}.fasta"'})


@api.post("/export")
async def export(request: Request, body: ExportRequest):
    export_limit.check(request)
    if len(body.ids) != len(body.sequences):
        raise HTTPException(422, detail={"message": "ids and sequences must have the same length.", "errors": []})
    try:
        ids, seqs, _ = validate_sequences(body.ids, body.sequences)
    except AlignmentError as exc:
        raise alignment_error(exc)
    col_offset = 0
    if body.region:
        r = body.region
        if r.row_end < r.row_start or r.col_end < r.col_start or r.row_end >= len(seqs) or r.col_end >= len(seqs[0]):
            raise HTTPException(422, detail={"message": "Selected region is outside the alignment.", "errors": []})
        ids = ids[r.row_start:r.row_end + 1]
        seqs = [s[r.col_start:r.col_end + 1] for s in seqs[r.row_start:r.row_end + 1]]
        col_offset = r.col_start
    async with render_slots:
        try:
            content = await run_in_threadpool(render_alignment, ids, seqs, col_offset, body.settings.model_dump(), body.format, body.dpi)
        except RenderError as exc:
            raise HTTPException(422, detail={"message": str(exc), "errors": []})
    suffix = f"_{body.dpi}dpi" if body.format == "png" else ""
    return Response(content, media_type=MEDIA_TYPES[body.format],
                    headers={"Content-Disposition": f'attachment; filename="ProteinColorBead{suffix}.{body.format}"'})


@api.get("/reference/legend")
async def reference_legend(format: Literal["png", "svg", "pdf"] = "png"):
    async with render_slots:
        content = await run_in_threadpool(render_reference_legend, format)
    return Response(content, media_type=MEDIA_TYPES[format], headers={"Cache-Control": "public, max-age=3600"})


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    errors = [f"{'.'.join(str(p) for p in e.get('loc', [])[1:])}: {e.get('msg')}" for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": {"message": "Invalid request parameters.", "errors": errors}})


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=False,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)
