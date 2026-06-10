#!/bin/bash
echo "====================================================="
echo "  BKS Fleet PMS Report Generator"
echo "====================================================="

# Check Python
if ! command -v python3 &> /dev/null; then
    echo "ERROR: Python3 tidak ditemukan"
    exit 1
fi

echo "Menginstall dependencies..."
pip3 install -r requirements.txt --quiet

echo ""
echo "====================================================="
echo "  Server: http://localhost:5050"
echo "  Ctrl+C untuk stop"
echo "====================================================="
echo ""

python3 app.py
