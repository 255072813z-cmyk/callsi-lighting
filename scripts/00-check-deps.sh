#!/usr/bin/env bash
# Check everything the local media pipeline needs and print the exact install commands for what's missing.
set -u
cd "$(dirname "$0")/.."
ok()   { printf "  \033[32m✓\033[0m %-28s %s\n" "$1" "$2"; }
miss() { printf "  \033[31m✗\033[0m %-28s %s\n" "$1" "$2"; MISSING+=("$3"); }
opt()  { printf "  \033[33m–\033[0m %-28s %s\n" "$1" "$2"; }
MISSING=()

echo "Runtime"
command -v node >/dev/null && ok "Node.js" "$(node -v)" || miss "Node.js" "needed for Next.js + S3 sync" "brew install node"
command -v python3 >/dev/null && ok "Python 3" "$(python3 --version 2>&1)" || miss "Python 3" "needed for PDF/CDR scripts" "xcode-select --install"

echo "Python venv (.venv)"
if [ -x .venv/bin/python ]; then
  for m in fitz:PyMuPDF pdfplumber:pdfplumber pypdfium2:PDFium PIL:Pillow numpy:numpy Quartz:PyObjC-Quartz; do
    mod=${m%%:*}; name=${m##*:}
    .venv/bin/python -c "import $mod" 2>/dev/null && ok "$name" "" || miss "$name" "" ".venv/bin/pip install -r scripts/requirements.txt"
  done
else
  miss ".venv" "not created" "python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt"
fi

echo "Optional engines / tools"
command -v pdftoppm >/dev/null && ok "Poppler" "$(pdftoppm -v 2>&1 | head -1)" || opt "Poppler" "not installed — PDFium is used instead (brew builds it from source on Intel Macs)"
command -v gs >/dev/null && ok "Ghostscript" "$(gs --version)" || opt "Ghostscript" "not installed — PyMuPDF handles PDF slimming"
[ -d /Applications/LibreOffice.app ] && ok "LibreOffice" "present (CDR→PDF fallback only)" || opt "LibreOffice" "not installed (not required)"

echo
if [ ${#MISSING[@]} -eq 0 ]; then echo "All required dependencies present."; exit 0; fi
echo "Install the missing pieces with:"
printf '%s\n' "${MISSING[@]}" | sort -u | sed 's/^/  /'
exit 1
