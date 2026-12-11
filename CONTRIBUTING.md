# Contributing to Squirrely

Welcome! Whether you are a first-time contributor, a student experimenting with traffic simulation, or a player with an idea for a wild new driver personality or highway level, you are warmly invited to participate.

## Non-Coders Are Welcome Too

You don't need to write code to help improve Squirrely! Opening a GitHub Issue to report a bug, pitch a new driver temperament or weather hazard, or share feedback on level balance is just as valuable as submitting a pull request.

## Local Development Workflow

1. **Fork** the repository on GitHub and clone your fork locally:
   ```bash
   git clone https://github.com/<your-username>/squirrely.git
   cd squirrely
   ```
2. **Run setup** (checks Node.js 20+ and installs dev dependencies):
   ```bash
   ./setup
   ```
3. **Create a branch** for your change:
   ```bash
   git checkout -b my-tweak
   ```
4. **Play and experiment locally**:
   ```bash
   ./serve
   ```
   Open `http://localhost:8080` to test your changes live.
5. **Run the full quality gate** before committing:
   ```bash
   ./check
   ```
   This checks formatting, linting, ThemeCAD palette constraints, Tartlet audio sanity, simulation unit tests, and the standalone production build.
6. **Commit, push, and open a Pull Request** against `main`.

## Documentation Guidelines

- **`COGNOTIK.md`** is shown to everyday players in the Cognotik Games arcade. Keep it warm, plain-spoken, and completely free of technical or build jargon whenever you document new features.
- **`README.md`** is for developers and forkers on GitHub. Update it if you add new scripts, directories, or configuration options.
