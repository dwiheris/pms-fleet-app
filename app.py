# app.py
# BKS Fleet PMS Report Web Application
# Run: python app.py  ->  open http://localhost:5050

import os
import re
import json
import shutil
import secrets
from datetime import datetime

from flask import (Flask, render_template, request, jsonify,
                   redirect, url_for, send_file, abort, Response)
from werkzeug.utils import secure_filename

from pms_processor import process_pms_files

# ── Configuration ────────────────────────────────────────────
app = Flask(__name__)
app.config['UPLOAD_FOLDER'] = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads')
app.config['REPORTS_FOLDER'] = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'reports')
app.config['MAX_CONTENT_LENGTH'] = 200 * 1024 * 1024  # 200 MB
app.secret_key = os.environ.get('BKS_SECRET_KEY', 'bks-pms-local-2026')

os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['REPORTS_FOLDER'], exist_ok=True)

ALLOWED_EXT = {'.xlsx', '.xlsm'}


@app.before_request
def require_online_login():
    """Protect every route when the online launcher supplies a password."""
    expected_password = os.environ.get('BKS_REPORT_PASSWORD')
    if not expected_password:
        return None

    expected_user = os.environ.get('BKS_REPORT_USER', 'bks')
    auth = request.authorization
    valid = (
        auth
        and secrets.compare_digest(auth.username or '', expected_user)
        and secrets.compare_digest(auth.password or '', expected_password)
    )
    if valid:
        return None

    return Response(
        'Login diperlukan untuk membuka BKS Fleet PMS Report.',
        401,
        {'WWW-Authenticate': 'Basic realm="BKS Fleet PMS Report", charset="UTF-8"'}
    )


def allowed_file(filename):
    return os.path.splitext(filename.lower())[1] in ALLOWED_EXT


def load_report_meta(period):
    path = os.path.join(app.config['REPORTS_FOLDER'], period, 'data.json')
    if not os.path.exists(path):
        return None
    with open(path, encoding='utf-8') as f:
        d = json.load(f)
    return {k: d.get(k) for k in ('period', 'period_display', 'vessel_count', 'created_at',
                                   'total_overdue', 'total_jobs', 'critical_count', 'warning_count',
                                   'ok_count', 'me_total_overdue', 'ae_total_overdue', 'notes')}


# ── Routes ────────────────────────────────────────────────────

@app.route('/')
def index():
    reports = []
    rf = app.config['REPORTS_FOLDER']
    for period_dir in sorted(os.listdir(rf), reverse=True):
        if os.path.isdir(os.path.join(rf, period_dir)):
            meta = load_report_meta(period_dir)
            if meta:
                reports.append(meta)
    return render_template('index.html', reports=reports)


@app.route('/process', methods=['POST'])
def process():
    period = request.form.get('period', '').strip()
    notes  = request.form.get('notes', '').strip()

    if not period or not re.match(r'^\d{4}-\d{2}$', period):
        return jsonify({'success': False, 'error': 'Format periode tidak valid (harus YYYY-MM)'}), 400

    files = request.files.getlist('pms_files')
    if not files or all(f.filename == '' for f in files):
        return jsonify({'success': False, 'error': 'Tidak ada file yang dipilih'}), 400

    temp_dir = os.path.join(app.config['UPLOAD_FOLDER'],
                            f"{period}_{int(datetime.now().timestamp())}")
    os.makedirs(temp_dir, exist_ok=True)

    saved, skipped = [], []
    for file in files:
        if file.filename and allowed_file(file.filename):
            fname = secure_filename(os.path.basename(file.filename))
            dest = os.path.join(temp_dir, fname)
            file.save(dest)
            saved.append(dest)
        elif file.filename:
            skipped.append(file.filename)

    if not saved:
        shutil.rmtree(temp_dir, ignore_errors=True)
        return jsonify({'success': False, 'error': 'Tidak ada file .xlsx yang valid'}), 400

    try:
        report_data = process_pms_files(saved, period, notes)
    except Exception as e:
        return jsonify({'success': False, 'error': f'Error proses: {str(e)}'}), 500
    finally:
        shutil.rmtree(temp_dir, ignore_errors=True)

    report_dir = os.path.join(app.config['REPORTS_FOLDER'], period)
    os.makedirs(report_dir, exist_ok=True)
    with open(os.path.join(report_dir, 'data.json'), 'w', encoding='utf-8') as f:
        json.dump(report_data, f, ensure_ascii=False, indent=2, default=str)

    return jsonify({
        'success': True,
        'period': period,
        'vessel_count': report_data['vessel_count'],
        'skipped': skipped,
        'redirect': url_for('view_report', period=period)
    })


@app.route('/report/<period>')
def view_report(period):
    data_path = os.path.join(app.config['REPORTS_FOLDER'], period, 'data.json')
    if not os.path.exists(data_path):
        return redirect(url_for('index'))
    with open(data_path, encoding='utf-8') as f:
        data = json.load(f)

    for vessel in data.get('vessels', []):
        ae_units = vessel.get('ae_rh') or {}
        vessel['ae_total_rh'] = round(sum(
            float(unit.get('rh') or 0) for unit in ae_units.values()
        ), 1)
        vessel['ae_period_rh'] = round(sum(
            float(unit.get('this_month') or 0) for unit in ae_units.values()
        ), 1)
        vessel.setdefault('me_period_rh', None)

    data['me_total_rh'] = round(sum(
        float(vessel.get('me_rh') or 0) for vessel in data.get('vessels', [])
    ), 1)
    data['me_period_rh'] = round(sum(
        float(vessel.get('me_period_rh') or 0) for vessel in data.get('vessels', [])
    ), 1)
    data['me_period_data_count'] = sum(
        1 for vessel in data.get('vessels', []) if vessel.get('me_period_rh') is not None
    )
    data['ae_total_rh'] = round(sum(
        vessel.get('ae_total_rh', 0) for vessel in data.get('vessels', [])
    ), 1)
    data['ae_period_rh'] = round(sum(
        vessel.get('ae_period_rh', 0) for vessel in data.get('vessels', [])
    ), 1)

    available_reports = []
    for report_period in sorted(os.listdir(app.config['REPORTS_FOLDER'])):
        meta = load_report_meta(report_period)
        if meta:
            available_reports.append({
                'period': report_period,
                'period_display': meta.get('period_display') or report_period
            })

    return render_template(
        'report.html',
        data=data,
        period=period,
        available_reports=available_reports
    )


@app.route('/report/<period>/vessel/<int:vessel_index>')
def vessel_detail(period, vessel_index):
    data_path = os.path.join(app.config['REPORTS_FOLDER'], period, 'data.json')
    if not os.path.exists(data_path):
        abort(404)

    with open(data_path, encoding='utf-8') as f:
        data = json.load(f)

    vessels = data.get('vessels', [])
    if vessel_index < 0 or vessel_index >= len(vessels):
        abort(404)

    vessel = vessels[vessel_index]
    ae_units = vessel.get('ae_rh') or {}
    vessel['ae_total_rh'] = round(sum(
        float(unit.get('rh') or 0) for unit in ae_units.values()
    ), 1)
    vessel['ae_period_rh'] = round(sum(
        float(unit.get('this_month') or 0) for unit in ae_units.values()
    ), 1)
    vessel.setdefault('me_period_rh', None)

    return render_template(
        'vessel_detail.html',
        data=data,
        vessel=vessel,
        vessel_index=vessel_index,
        period=period
    )


@app.route('/report')
def latest_report():
    periods = [
        report_period for report_period in os.listdir(app.config['REPORTS_FOLDER'])
        if load_report_meta(report_period)
    ]
    if not periods:
        return redirect(url_for('index'))
    return redirect(url_for('view_report', period=max(periods)))


@app.route('/report/<period>/data')
def report_data_dl(period):
    path = os.path.join(app.config['REPORTS_FOLDER'], period, 'data.json')
    if not os.path.exists(path):
        abort(404)
    return send_file(path, mimetype='application/json',
                     as_attachment=True, download_name=f'PMS_Data_{period}.json')


@app.route('/report/<period>/delete', methods=['POST'])
def delete_report(period):
    rdir = os.path.join(app.config['REPORTS_FOLDER'], period)
    if os.path.isdir(rdir):
        shutil.rmtree(rdir)
    return redirect(url_for('index'))


@app.route('/api/reports')
def api_reports():
    reports = []
    rf = app.config['REPORTS_FOLDER']
    for d in sorted(os.listdir(rf), reverse=True):
        m = load_report_meta(d)
        if m:
            reports.append(m)
    return jsonify(reports)


# ── Jinja2 filters ────────────────────────────────────────────
@app.template_filter('fmt_num')
def fmt_num(v):
    try: return f"{int(v):,}"
    except: return str(v)

@app.template_filter('fmt_rh')
def fmt_rh(v):
    try:
        number = float(v)
        return f"{number:,.1f}".rstrip('0').rstrip('.')
    except (TypeError, ValueError):
        return str(v)

@app.template_filter('status_class')
def status_class(s):
    return {'OK':'ok','WARNING':'warn','CRITICAL':'crit'}.get(str(s).upper(),'nodata')

@app.template_filter('od_color')
def od_color(pct):
    try:
        p = float(pct)
        if p <= 6:  return 'var(--ok)'
        if p <= 15: return 'var(--warn)'
        return 'var(--crit)'
    except: return 'var(--muted)'


if __name__ == '__main__':
    print("\n" + "=" * 55)
    print("  BKS Fleet PMS Report Generator")
    print("  Buka browser: http://localhost:5050")
    print("=" * 55 + "\n")
    app.run(debug=False, host='0.0.0.0', port=5050)
