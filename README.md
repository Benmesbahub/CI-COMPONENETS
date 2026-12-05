# ci-components

Reusable GitHub Actions building blocks shared by our projects (`backend-nodejs`, `frontend-react`, …).

Two kinds of components:

| Kind | What it is | How you call it |
| --- | --- | --- |
| **Composite action** | A set of steps you drop into your own job | `steps: - uses: Benmesbahub/ci-components/<action>@v1` |
| **Reusable workflow** | A whole job, ready to go | `jobs: <id>: uses: Benmesbahub/ci-components/.github/workflows/<file>.yml@v1` |

```
ci-components/
├── docker-build-publish/action.yml    # composite: build & push a Docker image
├── node-setup/action.yml              # composite: Node.js + npm cache + install
├── .github/workflows/
│   ├── node-ci.yml                    # reusable: install → lint → test → build
│   ├── docker-publish.yml             # reusable: build & push a Docker image
│   ├── lint.yml                       # this repo: actionlint + yamllint
│   ├── self-test.yml                  # this repo: run the actions against fixtures
│   └── release.yml                    # this repo: release + move the major tag
└── tests/fixtures/node-app/           # tiny app used by self-test
```

---

## Quick start: a complete pipeline for a Node project

```yaml
# .github/workflows/ci.yml in the consuming repo
name: CI

on:
  push:
    branches: [main]
    tags: ["v*"]
  pull_request:
  workflow_dispatch:

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true

permissions:
  contents: read

jobs:
  ci:
    uses: Benmesbahub/ci-components/.github/workflows/node-ci.yml@v1
    with:
      node-version: "22"

  docker:
    needs: ci
    permissions:
      contents: read
      packages: write
    uses: Benmesbahub/ci-components/.github/workflows/docker-publish.yml@v1
    with:
      dockerfile: docker/Dockerfile
      target: production        # optional
```

---

## Reusable workflows

### `node-ci.yml`

Checks out the repo, sets up Node (via `node-setup`), then runs `lint`, `test` and `build`
npm scripts. A script missing from `package.json` is skipped, not failed.

| Input | Default | Description |
| --- | --- | --- |
| `node-version` | `22` | Node.js version |
| `node-version-file` | `""` | e.g. `.nvmrc`; overrides `node-version` |
| `working-directory` | `.` | Directory with `package.json` |
| `lint` / `test` / `build` | `true` | Toggle each step |
| `upload-artifact` | `""` | Path to upload as artifact `build` (e.g. `dist`) |
| `runs-on` | `ubuntu-latest` | Runner label |

Output: `node-version`.

### `docker-publish.yml`

Wraps `docker-build-publish`. Pushes on every event except pull requests, where it only builds.
The caller job **must** grant `packages: write` to push to GHCR.

| Input | Default | Description |
| --- | --- | --- |
| `image` | caller's `owner/repo` | Image name without registry |
| `registry` | `ghcr.io` | Registry host |
| `context` | `.` | Build context |
| `dockerfile` | `Dockerfile` | Dockerfile path |
| `target` | `""` | Multi-stage target |
| `platforms` | `linux/amd64` | e.g. `linux/amd64,linux/arm64` |
| `build-args` | `""` | Newline-separated `KEY=value` |
| `tags` | `""` | Extra `docker/metadata-action` tag rules |
| `push` | `auto` | `auto` (not on PRs), `true`, `false` |
| `runs-on` | `ubuntu-latest` | Runner label |

Secrets (optional; GHCR needs neither): `REGISTRY_USERNAME`, `REGISTRY_PASSWORD`.
Outputs: `image`, `tags`, `digest`.

Docker Hub example:

```yaml
  docker:
    uses: Benmesbahub/ci-components/.github/workflows/docker-publish.yml@v1
    with:
      registry: docker.io
      image: <dockerhub-user>/my-app
    secrets:
      REGISTRY_USERNAME: ${{ secrets.DOCKERHUB_USERNAME }}
      REGISTRY_PASSWORD: ${{ secrets.DOCKERHUB_TOKEN }}
```

---

## Composite actions

Use these when you need extra steps of your own in the same job.

### `node-setup`

```yaml
steps:
  - uses: actions/checkout@v4
  - uses: Benmesbahub/ci-components/node-setup@v1
    with:
      node-version: "22"
  - run: npm test
```

| Input | Default | Description |
| --- | --- | --- |
| `node-version` | `22` | Node.js version |
| `node-version-file` | `""` | Overrides `node-version` |
| `working-directory` | `.` | Directory with `package.json` |
| `install` | `"true"` | `"false"` to skip installing |
| `install-args` | `""` | Extra args, e.g. `--omit=dev` |

Uses `npm ci` with npm caching when `package-lock.json` exists; otherwise `npm install`
without cache (and a notice telling you to commit a lockfile).
Outputs: `node-version`, `lockfile`.

### `docker-build-publish`

Builds with Buildx (GitHub Actions layer cache) and pushes to a registry, GHCR by default.

```yaml
permissions:
  contents: read
  packages: write

steps:
  - uses: actions/checkout@v4
  - uses: Benmesbahub/ci-components/docker-build-publish@v1
    with:
      image: ${{ github.repository_owner }}/my-app
      username: ${{ github.actor }}
      password: ${{ secrets.GITHUB_TOKEN }}
      dockerfile: docker/Dockerfile
      push: ${{ github.event_name != 'pull_request' }}
```

| Input | Default | Description |
| --- | --- | --- |
| `image` | required | Image name without registry (lowercased for you) |
| `registry` | `ghcr.io` | Registry host |
| `username` | required | Registry username |
| `password` | required | Registry password / token |
| `context` | `.` | Build context |
| `dockerfile` | `Dockerfile` | Dockerfile path |
| `target` | `""` | Multi-stage target |
| `platforms` | `linux/amd64` | Multi-platform sets up QEMU for you |
| `build-args` | `""` | Newline-separated `KEY=value` |
| `push` | `"true"` | `"false"` to build only |
| `tags` | `""` | Extra `docker/metadata-action` tag rules |

Outputs: `image`, `tags`, `digest`.

Default tags:

| Event | Tags |
| --- | --- |
| Push to default branch | `latest`, `<branch>`, `sha-<short>` |
| Push to other branch | `<branch>`, `sha-<short>` |
| Tag `v1.2.3` | `1.2.3`, `1.2`, `sha-<short>` |
| Pull request (build only) | `pr-<n>` |

---

## Versioning & releasing

Callers pin the **major** tag (`@v1`). Within a major, inputs and outputs only get added, never
removed or changed. A breaking change means `v2`.

To release, update `CHANGELOG.md`, merge to `main`, then:

```bash
git tag v1.2.3 && git push origin v1.2.3
```

`release.yml` creates the GitHub release and moves `v1` to the new tag.
For a commit you need to pin exactly, callers can use `@v1.2.3` or a full commit SHA.

## Developing

- `self-test.yml` runs the composite actions from the working tree (`uses: ./node-setup`)
  against `tests/fixtures/node-app`, so a PR is tested before it's tagged.
- The reusable workflows call the actions at `@v1`, so a change to an action reaches them
  only after it is released.
- Lint locally:
  ```bash
  docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:1.7.7 -color
  pipx run yamllint --strict .
  ```

## Access

If this repository is **private**, let the other repositories use it:
*Settings → Actions → General → Access → "Accessible from repositories owned by the user"*.
