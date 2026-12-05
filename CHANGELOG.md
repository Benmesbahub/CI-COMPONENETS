# Changelog

All notable changes to this project are documented here. Versions follow [SemVer](https://semver.org/):
a breaking change to any action or reusable workflow input/output bumps the major (`v1` → `v2`).

## [Unreleased]

### Added
- `docker-build-publish` composite action (moved from `CI-COMPONENTS`, same inputs/outputs).
- `node-setup` composite action: Node.js + npm cache + `npm ci`/`npm install`.
- Reusable workflows `node-ci.yml` and `docker-publish.yml`.
- Self-test, lint and release workflows for this repository.
