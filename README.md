# Docs for LabNow.ai

Source documentation for [doc.labnow.ai](https://doc.labnow.ai)

## Development setup

The `doc/` directory is a Git submodule. For a fresh clone, recursively clone the repository so the Wiki content is available:

```bash
git clone --recurse-submodules https://github.com/LabNow-ai/labnow-doc.git
cd labnow-doc
```

If you already cloned without submodules, initialize and fetch them from the repository root:

```bash
git submodule update --init --recursive
```

After pulling updates to the main repository, run the same submodule command to check out the pinned submodule revisions. For local site development, see [`web/README.md`](web/README.md).
