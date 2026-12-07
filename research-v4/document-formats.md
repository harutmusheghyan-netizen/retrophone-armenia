# Document Intelligence Engine

Support targets: PDF, DJVU, EPUB, FB2, MOBI, AZW/AZW3 (unencrypted only), CHM, DOC/DOCX, RTF, TXT, HTML/HTM, MHT/MHTML, XLS/XLSX/CSV, XML/JSON, TIFF/JPG/PNG, ZIP/RAR/7Z, ODT, PPT/PPTX.

Pipeline: discover authorized sources; identify format by signature; enforce download and decompression limits; sandbox parsers; disable macros, scripts and external XML entities; reject encrypted or unsupported files; extract text, tables and metadata; use multilingual OCR where needed; preserve URL, page or section, and provenance; normalize model identity and facts; verify at least 70% agreement across independent sources before accepting matching facts only; translate RU/HY/EN; validate and publish through existing authorized mechanisms.

Do not bypass DRM or access controls. Do not execute downloaded content. Preserve Etalon 4 and existing agents. Preview only until approved.

Status: requirements only; parsers, OCR, archive connectors and integration are not yet implemented or tested.
