# ProteinColorBead frontend

React 19 application (Create React App with CRACO, Tailwind CSS). See the repository [README](../README.md) and [docs/DEPLOYMENT.md](../docs/DEPLOYMENT.md).

```bash
cp .env.example .env          # REACT_APP_BACKEND_URL: empty = same origin (/api); http://localhost:8001 for local development
yarn install --frozen-lockfile
yarn start                    # development server on http://localhost:3000
yarn build                    # production build in build/
```

`REACT_APP_BACKEND_URL` is embedded at build time; rebuild after changing it.
