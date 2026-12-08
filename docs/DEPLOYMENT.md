# ProteinColorBead deployment guide

This guide explains how to install ProteinColorBead locally, deploy it on a Linux server (for example at a university or research institute), run it with Docker, and operate an independent instance for unpublished or confidential sequences. It does not depend on any particular hosting provider.

Placeholders used throughout:

| Placeholder | Meaning |
|---|---|
| `proteincolorbead.example.org` | the DNS name of your server |
| `/opt/proteincolorbead` | installation directory |
| `proteincolorbead` | system user that runs the backend |

Contents

- [A. System requirements](#a-system-requirements)
- [B. Local installation](#b-local-installation)
- [C. Linux server deployment (Nginx + systemd)](#c-linux-server-deployment-nginx--systemd)
- [D. Docker deployment](#d-docker-deployment)
- [E. Configuration reference](#e-configuration-reference)
- [F. Institutional self-hosting and confidential sequences](#f-institutional-self-hosting-and-confidential-sequences)
- [G. Updating and maintenance](#g-updating-and-maintenance)
- [H. Testing an installation](#h-testing-an-installation)
- [I. Troubleshooting](#i-troubleshooting)
- [J. Deployment under a URL subpath](#j-deployment-under-a-url-subpath)
- [K. Tested configurations and long-term maintenance](#k-tested-configurations-and-long-term-maintenance)

---

## A. System requirements

### Software

| Component | Required version | Notes |
|---|---|---|
| Linux | Debian 12, Ubuntu 22.04/24.04 or a comparable distribution | macOS works for local development. Windows is not tested (use WSL2 or Docker). |
| Python | 3.11 | Backend (FastAPI, Biopython, Matplotlib). Direct Python packages are pinned in `backend/requirements.prod.txt`; `backend/requirements.lock.txt` pins the complete tested environment, including transitive packages. |
| Node.js | 22 LTS or newer | Needed only to build the frontend. The production frontend is static files. |
| Yarn | 1.22 (classic) | `corepack enable` provides the version declared in `frontend/package.json`. |
| Fonts | DejaVu and Liberation | `fonts-dejavu-core` and `fonts-liberation` on Debian/Ubuntu. The export renderer offers DejaVu Sans/Serif/Sans Mono and Liberation Sans/Serif. |
| Nginx | 1.18 or newer | Reverse proxy and static file server (server deployment). |
| Apache HTTP Server | 2.4 | Alternative to Nginx; an example is provided for deployment under a URL subpath (section J). |
| Certbot | any current version | Optional, for Let's Encrypt HTTPS certificates. |
| Docker | Docker Engine 24+ with the Compose plugin v2.24+ | Only for the Docker deployment. |

No database, message queue or external API is required.

### Hardware

- **Memory.** Parsing a 30 MB alignment takes roughly 0.5–1 GB of RAM in one backend worker. With the default 3 Gunicorn workers and `MAX_CONCURRENT_PARSES=2`, provision **at least 4 GB RAM** (the provided systemd unit and Docker configuration cap the backend at 4 GB). On smaller servers use fewer workers (for example `-w 1` with 2 GB RAM).
- **CPU.** 2 cores are sufficient for a small group of users. Export rendering is CPU-bound; large PNG exports at high DPI can take tens of seconds.
- **Disk.** About 1.5 GB for the frontend build tools (`node_modules`), about 500 MB for the Python virtual environment, plus temporary space for uploads (up to 30 MB per upload in progress). The application stores no permanent data.
- **Browser.** A current desktop browser. Very large alignments (more than about 10 million residues) are held in browser memory and need a recent desktop machine.

### Network

- Inbound: HTTP (80) and/or HTTPS (443) to the server.
- Outbound, at install/update time only: the Python package index (pypi.org), the npm registry (registry.yarnpkg.com), GitHub and, for HTTPS, Let's Encrypt.
- The running backend makes **no outbound network connections**. See section F for what the browser loads.

---

## B. Local installation

Use this for development or for running ProteinColorBead on a single workstation.

### 1. Clone the repository

```bash
git clone https://github.com/angelbioinf/ProteinColorBead.git
cd ProteinColorBead
```

### 2. Install and start the backend

```bash
cd backend
python3.11 -m venv .venv
. .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.prod.txt -c requirements.lock.txt
cp .env.example .env        # defaults are fine locally; see section E
uvicorn server:app --host 127.0.0.1 --port 8001
```

Check it: `curl http://127.0.0.1:8001/api/health` returns `{"status":"ok"}`.

> For local development `CORS_ORIGINS` must allow the development frontend. Either set `CORS_ORIGINS=http://localhost:3000` in `backend/.env`, or remove the line (unset means all origins are allowed; do not do this on a public server).

### 3. Install and start the frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env
# edit .env:  REACT_APP_BACKEND_URL=http://localhost:8001
corepack enable             # optional; provides the pinned Yarn version
yarn install --frozen-lockfile
yarn start
```

### 4. Open ProteinColorBead

Open <http://localhost:3000> and go to **MSA Visualizer**.

> `REACT_APP_BACKEND_URL` is the address of the backend **without** `/api`. Leave it empty when the frontend and the API are served from the same origin (the production setups in this guide). It is embedded at build time, so rebuild the frontend after changing it.

---

## C. Linux server deployment (Nginx + systemd)

Architecture: Nginx serves the static frontend build and forwards `/api/` to the backend (Gunicorn with Uvicorn workers) listening on `127.0.0.1:8001`. Frontend and API share one origin, so no CORS configuration is needed for normal use.

```
browser ──HTTPS──> Nginx ──/api/──> Gunicorn/Uvicorn (127.0.0.1:8001, systemd)
                     └── /  ──> /opt/proteincolorbead/frontend/build (static files)
```

### 1. Install system packages (Debian/Ubuntu)

```bash
sudo apt update
sudo apt install -y git python3.11 python3.11-venv nginx certbot python3-certbot-nginx \
                    fonts-dejavu-core fonts-liberation curl
# Node.js 22 LTS: use your distribution package if it is >= 22, or NodeSource / nvm.
node --version
```

On Ubuntu releases that do not ship Python 3.11, install it from the distribution's backports or the deadsnakes PPA, or use the Docker deployment.

### 2. Create the service user and get the code

```bash
sudo useradd --system --create-home --home-dir /opt/proteincolorbead --shell /usr/sbin/nologin proteincolorbead
sudo -u proteincolorbead git clone https://github.com/angelbioinf/ProteinColorBead.git /opt/proteincolorbead/app
```

The examples below use `/opt/proteincolorbead` as the directory that contains `backend/` and `frontend/`. Either clone directly into `/opt/proteincolorbead` (empty directory) or adjust the paths in `deploy/systemd/proteincolorbead.service` and `deploy/nginx/proteincolorbead.conf`. For the remainder of this guide:

```bash
APP=/opt/proteincolorbead/app     # adjust if you cloned elsewhere
```

### 3. Backend

```bash
cd $APP
sudo -u proteincolorbead python3.11 -m venv $APP/venv
sudo -u proteincolorbead $APP/venv/bin/pip install -r backend/requirements.prod.txt -c backend/requirements.lock.txt
sudo -u proteincolorbead cp backend/.env.example backend/.env
sudo -u proteincolorbead nano backend/.env       # set CORS_ORIGINS=https://proteincolorbead.example.org
sudo chmod 640 backend/.env
```

### 4. Frontend production build

```bash
cd $APP/frontend
sudo -u proteincolorbead cp .env.example .env    # REACT_APP_BACKEND_URL stays empty (same origin)
sudo -u proteincolorbead yarn install --frozen-lockfile
sudo -u proteincolorbead yarn build              # output: $APP/frontend/build
```

### 5. systemd service

```bash
sudo cp $APP/deploy/systemd/proteincolorbead.service /etc/systemd/system/
sudo sed -i "s#/opt/proteincolorbead#$APP#g" /etc/systemd/system/proteincolorbead.service
sudo systemctl daemon-reload
sudo systemctl enable --now proteincolorbead
systemctl status proteincolorbead
curl http://127.0.0.1:8001/api/health
```

The unit runs Gunicorn with 3 Uvicorn workers on `127.0.0.1:8001` (not reachable from the network), a 180 s timeout, worker recycling after 500 requests, a private `/tmp` (`PrivateTmp=true`), a read-only system (`ProtectSystem=strict`) and a 4 GB memory cap. Adjust `-w` and `MemoryMax` to your server.

### 6. Nginx

```bash
sudo cp $APP/deploy/nginx/proteincolorbead.conf /etc/nginx/sites-available/proteincolorbead
sudo sed -i "s#proteincolorbead.example.org#YOUR.DOMAIN#g; s#/opt/proteincolorbead#$APP#g" /etc/nginx/sites-available/proteincolorbead
sudo ln -s /etc/nginx/sites-available/proteincolorbead /etc/nginx/sites-enabled/
```

Nginx needs read access to the build directory (`$APP/frontend/build`), for example `sudo chmod o+rx /opt/proteincolorbead /opt/proteincolorbead/app /opt/proteincolorbead/app/frontend` or add the Nginx user to the `proteincolorbead` group.

The provided site configuration:

- redirects HTTP to HTTPS;
- sets `client_max_body_size 35m` (must exceed `MAX_UPLOAD_MB=30`);
- rate-limits `/api/` to 5 requests/s per IP (burst 20);
- passes the real client address in `X-Forwarded-For` (used by the backend rate limiter);
- sets `proxy_read_timeout 200s` for large exports;
- serves the single-page application with `try_files $uri /index.html`.

### 7. HTTPS

With Let's Encrypt (the server must be reachable from the internet on port 80):

```bash
# Obtain the certificate first (temporarily comment out the 443 server block, or use --standalone with Nginx stopped)
sudo certbot certonly --nginx -d YOUR.DOMAIN
sudo nginx -t && sudo systemctl reload nginx
```

Certbot installs a renewal timer automatically. For servers that are only reachable inside the institutional network, use a certificate issued by your institution's IT service and set `ssl_certificate` / `ssl_certificate_key` accordingly.

### 8. Verify

```bash
$APP/scripts/check_deployment.sh https://YOUR.DOMAIN
```

### Operating the service

| Task | Command |
|---|---|
| Restart backend | `sudo systemctl restart proteincolorbead` |
| Stop / start | `sudo systemctl stop proteincolorbead` / `sudo systemctl start proteincolorbead` |
| Backend logs | `sudo journalctl -u proteincolorbead -f` (last hour: `--since "1 hour ago"`) |
| Reload Nginx after config change | `sudo nginx -t && sudo systemctl reload nginx` |
| Nginx logs | `/var/log/nginx/access.log`, `/var/log/nginx/error.log` |

A changed `backend/.env` takes effect after a backend restart. A changed frontend requires `yarn build` (no restart; Nginx serves the new files immediately).

---

## D. Docker deployment

The repository contains a backend image (`backend/Dockerfile`: Python 3.11 slim + fonts + Gunicorn), a frontend image (`frontend/Dockerfile`: Node 22 build stage, then static files served by Nginx) and a Compose file with a reverse proxy. No database or other service is added.

> **Validation status for version 3.4.0:** the Docker deployment was validated by the author on 2026-12-08 with the final release candidate (Apple M3 Max, ARM64, macOS Sonoma 14.6.1, Docker Engine 29.9.3, Docker Compose 5.7.0): `scripts/docker_verify.sh`, Compose build and start-up, `scripts/check_deployment.sh`, a manual functional check of the local instance and Compose shutdown all passed, with FastAPI 0.165.2 and Starlette 1.10.0 installed in the backend image. Docker on Linux x86-64 and Docker under a URL subpath have not been validated; run `scripts/docker_verify.sh` (below) on the target host before production use.

### HTTP (local or behind an existing institutional HTTPS proxy)

```bash
git clone https://github.com/angelbioinf/ProteinColorBead.git
cd ProteinColorBead
cp .env.example .env            # edit limits / PCB_HTTP_PORT / CORS_ORIGINS / WEB_CONCURRENCY
docker compose up -d --build
docker compose ps
scripts/check_deployment.sh http://localhost:8080
```

Open `http://SERVER:8080`. Plain HTTP must not be used across untrusted networks; put it behind HTTPS.

### HTTPS with Let's Encrypt

```bash
sed -i 's/proteincolorbead.example.org/YOUR.DOMAIN/g' deploy/nginx/docker-https.conf
sudo mkdir -p /var/www/certbot
sudo certbot certonly --standalone -d YOUR.DOMAIN          # port 80 must be free at this moment
docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
```

Renewal (for example in a weekly cron job or systemd timer):

```bash
sudo certbot renew --webroot -w /var/www/certbot \
  --post-hook "docker compose -f /path/to/ProteinColorBead/docker-compose.yml -f /path/to/ProteinColorBead/docker-compose.https.yml exec proxy nginx -s reload"
```

### Verify the Docker deployment without affecting existing services

`scripts/docker_verify.sh` builds the images, starts a temporary copy of the stack, runs `scripts/check_deployment.sh` against it and removes it again:

```bash
scripts/docker_verify.sh            # uses http://127.0.0.1:18080
scripts/docker_verify.sh 19090      # another free port
KEEP_IMAGES=1 scripts/docker_verify.sh   # keep the built images for faster reruns
```

Isolation guarantees, by design of the script:

- It uses its own Compose project name (`pcbverify<process id>`), so its containers, network and images never replace or stop an existing ProteinColorBead stack or any other Compose project.
- It publishes a single port bound to **127.0.0.1 only** (default 18080) and refuses to start if that port is already in use. Ports 80 and 443 are not used (the HTTPS override is not loaded).
- It does not read or modify system Nginx, systemd units or certificates.
- On exit, also after a failure or Ctrl-C, it runs `docker compose down --volumes --remove-orphans --rmi local` for its own project only, removing its containers, network and the images it built. Base images it pulled (`python`, `node`, `nginx`) stay in the local Docker cache.
- If no `.env` exists, it uses a temporary copy of `.env.example` and deletes it afterwards; an existing `.env` is used read-only.

The script prints `RESULT: PASSED` or `RESULT: FAILED` and exits with a non-zero status on failure, showing the last container logs if the API does not become healthy within 180 s. The first build downloads base images and packages and can take several minutes. Requirements: Docker Engine with the Compose plugin, `curl` and `python3` on the host, and permission to run `docker` (root or membership in the `docker` group).

### Container details

- The backend container is read-only, with an in-memory `/tmp` (tmpfs). Upload temporary files therefore never reach the host disk.
- The backend has 4 GB / 2 CPU limits (`docker-compose.yml`). `WEB_CONCURRENCY` sets the number of Gunicorn workers.
- Only the proxy publishes a port. Backend and frontend containers are reachable only on the internal Compose network.
- Logs: `docker compose logs -f backend`, `docker compose logs -f proxy`.
- Restart: `docker compose restart backend`. Stop: `docker compose down`.

---

## E. Configuration reference

### Backend (`backend/.env` for bare metal, `.env` in the repository root for Docker)

| Variable | Default | Meaning |
|---|---|---|
| `CORS_ORIGINS` | `*` if unset | Comma-separated origins allowed to call the API from another site. The provided setups are same-origin, so set it to your own URL. Never leave it unset on a public server. |
| `MAX_UPLOAD_MB` | 30 | Maximum upload size per file (MiB). Nginx `client_max_body_size` must be larger (35m in the provided configurations). The browser-side check (`MAX_MB` in `frontend/src/components/msa/UploadZone.jsx`) must be changed to match. |
| `MAX_SEQUENCES` | 20000 | Maximum sequences per alignment |
| `MAX_ALIGNMENT_LENGTH` | 100000 | Maximum alignment columns |
| `MAX_TOTAL_RESIDUES` | 40000000 | Maximum alignment characters per upload (memory protection) |
| `MAX_CONCURRENT_PARSES` | 2 | Parallel parses per worker |
| `MAX_EXPORT_CELLS` | 200000 | Maximum residues per PNG/PDF export (SVG: half) |
| `MAX_EXPORT_MEGAPIXELS` | 200 | Maximum PNG size |
| `MAX_CONCURRENT_RENDERS` | 2 | Parallel Matplotlib renders per worker |
| `RATE_LIMIT_PER_MINUTE` | 60 | Parse requests per client IP per minute (per worker) |
| `EXPORT_RATE_LIMIT_PER_MINUTE` | 20 | Export requests per client IP per minute (per worker) |
| `UPLOAD_TMP_DIR` | system temporary directory | Directory for transient upload files |
| `WEB_CONCURRENCY` | 3 (Docker image) | Gunicorn workers (Docker; bare metal uses `-w` in the systemd unit) |
| `PCB_HTTP_PORT` | 8080 | Host port of the Docker HTTP proxy |
| `PCB_BIND_ADDRESS` | 0.0.0.0 | Host address the Docker HTTP proxy listens on; `127.0.0.1` makes it reachable only from the server itself (for example behind an existing institutional proxy) |

### Frontend (`frontend/.env`, build time)

| Variable | Meaning |
|---|---|
| `REACT_APP_BACKEND_URL` | Backend base URL without `/api`. Empty = same origin (production). `http://localhost:8001` for local development. For a subpath deployment, the subpath (for example `/proteincb`). |
| `PUBLIC_URL` | Base path of the application. Unset or empty = server root. For a subpath deployment, the subpath without a trailing slash (for example `/proteincb`); see section J. |

### Security notes

- Upload size is enforced by the backend itself (`UploadSizeGuard` in `backend/server.py`): a declared `Content-Length` above `MAX_UPLOAD_MB` is rejected with HTTP 413 before the body is read, and a body sent without `Content-Length` (chunked) is counted while it arrives and cut off at the limit. The check does not depend on the `Host` header. The proxy body limit (`client_max_body_size`, `LimitRequestBody`) remains a second barrier.
- Do not expose port 8001 publicly. The backend trusts the `X-Forwarded-For` header set by the proxy for its per-IP rate limits; if clients can reach the backend directly they can bypass those limits.
- The development server (`yarn start`) and `uvicorn --reload` are for development only. Production uses the static build and Gunicorn.
- Keep `.env` files out of version control (they are listed in `.gitignore`). The provided `.env.example` files contain placeholders only; ProteinColorBead needs no API keys or passwords.
- Keep the operating system, Python packages and Nginx updated (section G).

---

## F. Institutional self-hosting and confidential sequences

The statements in this section describe the behaviour of the source code in this repository (`backend/server.py`, `backend/msa_core/`, `frontend/src/`) and of the deployment files in `deploy/`. They do not cover changes made by an operator or additional infrastructure (load balancers, backups, monitoring agents) at your site.

### Where uploaded alignments are processed

- **File upload** (`POST /api/alignment/parse`): the browser sends the file to your ProteinColorBead backend. The backend streams it in 1 MB chunks to a temporary file created with Python's `tempfile.mkstemp` (name `msa_*.upload`) in `UPLOAD_TMP_DIR` or the system temporary directory, parses it with Biopython, and returns the parsed alignment (identifiers and sequences) to the browser as JSON.
- **Pasted text** (`POST /api/alignment/parse-text`): parsed in memory; no file is written by the application.
- **Figure export** (`POST /api/export`): the browser sends the identifiers and sequences (all of them, or the selected region) with the figure settings. The figure is rendered in memory with Matplotlib and returned as a download. The application writes no file.
- After parsing, the alignment is held **only in the browser's memory** (React state). The frontend does not use cookies, `localStorage`, `sessionStorage` or IndexedDB. Reloading or closing the page discards the alignment.

### Storage and deletion

- There is **no database** and no permanent storage of sequences or results by the application.
- The upload temporary file is deleted in a `finally` block as soon as parsing ends, whether it succeeds or fails. If the worker process is killed during parsing (for example out-of-memory kill, power loss, `kill -9`), the file can remain. Mitigations provided:
  - systemd: `PrivateTmp=true` gives the service its own `/tmp`, which systemd removes when the service stops;
  - Docker: `/tmp` is an in-memory tmpfs that disappears with the container.
  For other setups, an operator can remove leftovers periodically, for example `find /tmp -name 'msa_*.upload' -mmin +60 -delete`.
- **Nginx request buffering:** Nginx buffers request bodies larger than `client_body_buffer_size` (8–16 KB by default) to temporary files in its `client_body_temp_path` before passing them to the backend, and deletes them when the request completes. Uploads and large export requests therefore briefly exist on the Nginx server's disk. To avoid this, place `client_body_temp_path` on a tmpfs, or raise `client_body_buffer_size` (memory cost per concurrent request).
- Temporary files are **not encrypted** by the application. Use full-disk encryption or tmpfs if your policy requires it.
- Data in transit is encrypted only if you configure HTTPS (sections C.7 and D).

### Logs

- The application code does not log request contents: it writes no sequence data, identifiers or file names to logs.
- With the provided systemd unit and Docker image, Gunicorn writes only process start/stop and error messages (journald or `docker compose logs`); it writes **no per-request access log** because no `--access-logfile` is configured. If an operator adds one, or runs `uvicorn` directly (development), each request is logged with time, client IP, method, path, query string and status code. The only query parameter used by the API is `padding` (terminal gap mode). Sequence data and file names travel in the request body and are not part of these lines.
- Nginx access logs record time, client IP, request line, status, size, referrer and user agent. Error logs may include the request line.
- Unhandled server errors are logged as Python tracebacks; these contain code locations, not request bodies.
- These statements were checked on a test installation: after running the full test suite through Nginx and Gunicorn, neither log contained sequence content or file names, and no `msa_*.upload` file remained in the temporary directory.
- Log retention is controlled by your journald, Docker and logrotate settings.

### External services and data transfers

- The backend makes **no outbound network requests** and sends no sequence data anywhere.
- The frontend has no analytics, tracking or telemetry code.
- The interface fonts (IBM Plex Sans, IBM Plex Mono, Source Serif 4; SIL Open Font License 1.1) are bundled into the frontend build from the `@fontsource` packages and served by your own server. The browser loads no fonts or scripts from third-party servers.
- The About page links to the laboratory website (`http://lmc.uab.cat`); it is contacted only if a user clicks the link.
- Installation and updates download packages from PyPI and the npm registry.

### Network access

- Users need HTTP(S) access to the server. The backend itself needs no internet access at runtime and can run on an isolated network, provided the frontend build and Python packages are installed beforehand.

### Restricting access to institutional users

ProteinColorBead has no user accounts. Restrict access at the web server or network level, for example:

- **Network ranges** (in the Nginx `server` block):

  ```nginx
  allow 10.0.0.0/8;          # institutional network / VPN range (example)
  allow 192.168.0.0/16;
  deny all;
  ```

- **HTTP basic authentication:**

  ```bash
  sudo apt install -y apache2-utils
  sudo htpasswd -c /etc/nginx/proteincolorbead.htpasswd USERNAME
  ```

  ```nginx
  auth_basic "ProteinColorBead";
  auth_basic_user_file /etc/nginx/proteincolorbead.htpasswd;
  ```

- **Institutional single sign-on:** put an authenticating proxy (for example oauth2-proxy with your identity provider, or your institution's Shibboleth/SAML gateway) in front of Nginx.
- **VPN-only access** or a firewall rule restricting ports 80/443.

Apply the same restriction to `/` and `/api/` (placing the directives at `server` level does this).

---

## G. Updating and maintenance

### Update to a new version (bare metal)

```bash
cd $APP
sudo -u proteincolorbead git fetch --tags
git -C $APP log --oneline -1                      # note the current version for rollback
sudo -u proteincolorbead git pull                 # or: git checkout <tag>
sudo -u proteincolorbead $APP/venv/bin/pip install -r backend/requirements.prod.txt -c backend/requirements.lock.txt
cd frontend && sudo -u proteincolorbead yarn install --frozen-lockfile && sudo -u proteincolorbead yarn build
sudo systemctl restart proteincolorbead
$APP/scripts/check_deployment.sh https://YOUR.DOMAIN
```

Compare `backend/.env.example` with your `backend/.env` after updates; new settings may have been added.

### Update (Docker)

```bash
git pull
docker compose up -d --build      # add -f docker-compose.https.yml if you use HTTPS
scripts/check_deployment.sh http://localhost:8080
```

### Restore a previous version

```bash
cd $APP
sudo -u proteincolorbead git checkout <previous-commit-or-tag>
sudo -u proteincolorbead $APP/venv/bin/pip install -r backend/requirements.prod.txt -c backend/requirements.lock.txt
cd frontend && sudo -u proteincolorbead yarn install --frozen-lockfile && sudo -u proteincolorbead yarn build
sudo systemctl restart proteincolorbead
```

With Docker: `git checkout <previous-commit-or-tag> && docker compose up -d --build`.

Because the application stores no data, rolling back has no data migration step.

### Routine maintenance

- Operating system and Nginx security updates (`apt upgrade`).
- Python dependencies are pinned for reproducibility: direct packages in `backend/requirements.prod.txt`, the complete tested environment in `backend/requirements.lock.txt`. To update them, change the versions in `requirements.prod.txt`, install into an empty virtual environment, run the tests (section H), and regenerate the lock file with `pip freeze` before deploying.
- Frontend dependencies are pinned by `frontend/yarn.lock`.
- Check certificate renewal: `sudo certbot renew --dry-run`.

---

## H. Testing an installation

### Smoke test of a running instance

```bash
scripts/check_deployment.sh https://YOUR.DOMAIN        # or http://127.0.0.1:8001 for the backend alone
```

It checks: health endpoint; symbol specification (20 amino acids, 4 colour groups); pasted-text parsing; file upload with terminal gap padding; PNG, SVG and PDF export; and, when given the public URL, that the frontend is served.

Then, in a browser: open **MSA Visualizer**, load the demonstration alignment, check that the viewer displays symbols, change a Customize option, and export PNG, SVG and PDF.

### Docker stack

```bash
scripts/docker_verify.sh
```

Builds, starts, checks and removes a temporary, isolated Docker stack (see section D).

### Backend test suite

The suite calls a running backend over HTTP. Run it **directly against the backend** (not through Nginx, whose `limit_req` rate limit rejects the rapid test requests), with high application rate limits:

```bash
cd backend
pip install -r requirements-dev.txt -c requirements.lock.txt
RATE_LIMIT_PER_MINUTE=100000 EXPORT_RATE_LIMIT_PER_MINUTE=100000 uvicorn server:app --port 8001 &
REACT_APP_BACKEND_URL=http://127.0.0.1:8001 python -m pytest -q -n 0 tests
```

Expected result: all tests pass (350 in version 3.4.0).

### Frontend test suite and production build

```bash
cd frontend
yarn install --frozen-lockfile
CI=true yarn test --watchAll=false      # 123 tests in version 3.4.0 (473 with the backend suite)
yarn build
```

---

## I. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Page loads but "Could not load the symbol specification" | `/api/` is not reaching the backend. Check `systemctl status proteincolorbead`, `curl http://127.0.0.1:8001/api/health`, and the Nginx `location /api/` block. For local development, check `REACT_APP_BACKEND_URL` and `CORS_ORIGINS`. |
| Requests go to `undefined/api/...` | `REACT_APP_BACKEND_URL` was not defined at build time. Create `frontend/.env` from `.env.example` and rebuild. |
| Upload fails with HTTP 413 | File larger than `MAX_UPLOAD_MB`, or a proxy limit. Check Nginx `client_max_body_size` and any institutional proxy in front of it. |
| Direct API upload of a 30–35 MB file returns HTTP 502 instead of 413 | The backend rejects oversized uploads from the `Content-Length` header before reading the body; Nginx then reports the closed connection as 502. The web interface checks the size before uploading, so browser users see the normal "file too large" message. |
| Raising the upload limit above 30 MB has no effect in the browser | The limit is set in three places: `MAX_UPLOAD_MB` (backend), `client_max_body_size` (Nginx, keep it a few MB larger) and `MAX_MB` in `frontend/src/components/msa/UploadZone.jsx` (rebuild the frontend). |
| HTTP 429 "Too many requests" | Per-IP rate limit reached (backend or Nginx). Adjust `RATE_LIMIT_PER_MINUTE`, `EXPORT_RATE_LIMIT_PER_MINUTE` or `limit_req`. Behind another proxy, make sure the real client IP reaches Nginx; otherwise all users share one IP. |
| HTTP 502/504 on large exports | Export took longer than the timeouts or the worker was killed. Check `journalctl -u proteincolorbead`; lower DPI, export a region, or raise `--timeout` / `proxy_read_timeout`. |
| Worker killed / HTTP 503 on large files | Not enough memory. Reduce workers (`-w`) or `MAX_CONCURRENT_PARSES`, or add RAM. |
| Fonts in exported figures look different | DejaVu/Liberation fonts missing on the server. Install `fonts-dejavu-core fonts-liberation` and restart the backend. |
| Blank page after reload on a sub-page | Static server lacks the SPA fallback. Keep `try_files $uri /index.html;`. |
| `yarn install --frozen-lockfile` fails | Use Yarn 1.22 (`corepack enable`) and Node.js 22+. |
| Under a subpath, menu links leave the subpath, sub-pages show the home page or the methodology figure is missing | The frontend was built without `PUBLIC_URL`. Rebuild as described in section J. |

---

## J. Deployment under a URL subpath

ProteinColorBead can be published below a path of an existing site, for example `https://www.example.org/proteincb/`, instead of at the root of its own host name. The subpath is chosen when the frontend is built; nothing in the source code refers to a particular path. The backend is unchanged and still serves `/api/...`; the web server maps `<subpath>/api/` to it.

Replace `/proteincb` below with your own subpath (no trailing slash).

### 1. Build the frontend for the subpath

```bash
cd $APP/frontend
PUBLIC_URL=/proteincb REACT_APP_BACKEND_URL=/proteincb yarn build
```

- `PUBLIC_URL` sets the base path of pages, links and static files (JavaScript, CSS, methodology figure, licence text, video, subtitles).
- `REACT_APP_BACKEND_URL` makes the browser call `/proteincb/api/...`.

Both values are embedded in the build. A build made for one path does not work under another path or at the root; rebuild after changing them. Without these variables the build is a root deployment, exactly as in sections C and D.

Install and start the backend as in section C (steps 1–3 and 5). In `backend/.env`, `CORS_ORIGINS` is the origin of the site without the path, for example `https://www.example.org`.

### 2. Web server

The web server has to do three things: serve the build directory under the subpath, answer unknown paths below the subpath with `index.html` (so that reloading `/proteincb/docs` works), and forward `/proteincb/api/` to `http://127.0.0.1:8001/api/`.

**Nginx** — add the blocks of [`deploy/nginx/subpath-example.conf`](../deploy/nginx/subpath-example.conf) to the existing `server { }` block, adjust the build directory, then `sudo nginx -t && sudo systemctl reload nginx`. To keep the API rate limit of section C, declare the `limit_req_zone` of `deploy/nginx/proteincolorbead.conf` at `http` level and add `limit_req zone=pcb_api burst=20 nodelay;` to the API location.

**Apache HTTP Server 2.4** — enable the modules and include [`deploy/apache/subpath-example.conf`](../deploy/apache/subpath-example.conf) in the existing `<VirtualHost>`:

```bash
sudo a2enmod proxy proxy_http alias dir mime headers
sudo cp $APP/deploy/apache/subpath-example.conf /etc/apache2/conf-available/proteincolorbead.conf
sudo nano /etc/apache2/conf-available/proteincolorbead.conf      # adjust /proteincb and the build directory
# add inside the <VirtualHost> of the site:  Include conf-available/proteincolorbead.conf
sudo apachectl configtest && sudo systemctl reload apache2
```

The Apache example has no request rate limit; the backend's own per-IP limits (`RATE_LIMIT_PER_MINUTE`, `EXPORT_RATE_LIMIT_PER_MINUTE`) still apply. Apache needs read access to the build directory.

### 3. Verify

```bash
$APP/scripts/check_deployment.sh https://www.example.org/proteincb
B=https://www.example.org/proteincb
curl -s -o /dev/null -w "%{http_code}\n" $B/docs                                   # 200 (SPA fallback)
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" -r 0-99 $B/media/ProteinColorBead_introduction.mp4    # 206 video/mp4
curl -s -o /dev/null -w "%{http_code} %{content_type}\n" $B/media/ProteinColorBead_introduction_en.vtt        # 200
```

Then, in a browser: open `/proteincb/`, follow every menu link, reload the browser on `/proteincb/docs` and `/proteincb/methodology` (the methodology figure must be visible), upload an alignment, export a figure, and play the demonstration video with subtitles.

Notes:

- **Video.** The player needs HTTP range requests (status 206) to seek; Nginx and Apache support them for static files by default.
- **Subtitles.** Nginx's default MIME table has no entry for `.vtt` and serves it as `text/plain`; the Apache example declares `text/vtt`. The player fetches the subtitles itself and works with either.
- **Docker.** The provided Docker stack serves the application at the root of its port. Building the images for a subpath is not provided and has not been tested.

---

## K. Tested configurations and long-term maintenance

### What was tested for version 3.4.0

**Automated validation** (Linux arm64 container, Python 3.11, Node.js 22):

| Check | Result |
|---|---|
| Backend test suite | 350 passed |
| Frontend test suite | 123 passed |
| Total | 473 passed |
| Clean installation from `requirements.lock.txt` and `yarn.lock`; production builds for the server root and for `/proteincb` | Passed |
| Root deployment behind Nginx 1.22 with `frontend/nginx.spa.conf` and `deploy/nginx/docker-http.conf` (run as plain Nginx, without Docker) | Passed |
| Subpath deployment behind Nginx 1.22 with `deploy/nginx/subpath-example.conf` | Passed |
| Subpath deployment behind Apache 2.4 (Debian 12) with `deploy/apache/subpath-example.conf` | Passed |
| Upload size protections (manipulated `Host`, missing `Content-Length`) directly on the backend and through Nginx and Apache | Passed |
| Scripted browser-engine runs on Linux (Chromium, Firefox/Gecko and WebKit builds) against the three deployments above | Passed |

The browser-engine runs are scripted engine builds, not the desktop browsers listed below.

**Validation performed by the author** (2026-12-08, Apple M3 Max, ARM64, macOS Sonoma 14.6.1):

| Check | Result |
|---|---|
| Docker (Docker Engine 29.9.3, Docker Compose 5.7.0), final release candidate: archive SHA-256 verification, `scripts/docker_verify.sh`, Compose build and start-up, `scripts/check_deployment.sh`, manual functional check of the local instance, Compose shutdown | Passed |
| Backend dependency versions in the Docker image | FastAPI 0.165.2, Starlette 1.10.0 |
| Manual functional validation in desktop browsers (20-step checklist, second release candidate): Apple Safari 17.6, Google Chrome 158.0.8127.108, Mozilla Firefox 162.0, Microsoft Edge 158.0.4370.61 | Passed; one issue found, in export file names |
| Export file names after correction (final release candidate): 16 targeted region-export checks across the four browsers | Passed |

**Not validated:**

| Configuration | Status |
|---|---|
| Actual institutional deployment | Not validated |
| Docker on Linux x86-64 | Not validated |
| Docker deployment under a URL subpath | Not provided, not validated |
| Mobile browsers | Not validated |
| systemd unit, HTTPS/Certbot steps and `deploy/nginx/proteincolorbead.conf` as a whole | Not re-tested for 3.4.0 |
| x86-64 servers, Python versions other than 3.11, Node.js 20 | Not tested |

### Keeping an instance running

The application has no database and no stored data, so maintenance consists of keeping the platform supported:

| Component | Version used | End of upstream support | Action |
|---|---|---|---|
| Python | 3.11 | October 2027 | Move to a newer Python before that date: install into an empty virtual environment, run the backend tests, regenerate `requirements.lock.txt`. |
| Node.js (build only) | 22 LTS | April 2027 | Build with the next LTS release; run the frontend tests and the build. Node.js is not needed at run time. |
| Create React App build tooling | `react-scripts` 5.0.1 | No longer developed upstream | Build-time only. The static build keeps working without it; a future release may need to change the build tool. |
| Operating system, Nginx/Apache, TLS certificates | — | Distribution-dependent | Regular security updates; check certificate renewal. |

Recommended routine, at least once a year and after any security announcement affecting FastAPI, Starlette, Uvicorn, Gunicorn or python-multipart: run `pip-audit -r backend/requirements.prod.txt` and `yarn audit --groups dependencies`, update the affected packages, run both test suites and `scripts/check_deployment.sh`, and regenerate the lock file.
