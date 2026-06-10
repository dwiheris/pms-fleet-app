# pms_processor.py
# BKS Fleet PMS Report Processor
# Extracts ME, AE, and overall PMS data from vessel Excel files

from openpyxl import load_workbook
from collections import defaultdict
from datetime import datetime
import os
import re


def detect_vessel_name(wb, filename):
    """Detect vessel name from workbook content, fall back to filename"""
    for sheet_name in ['DASHBOARD', 'Dashboard']:
        if sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            for row in ws.iter_rows(max_row=5, values_only=True):
                for val in row:
                    if val and isinstance(val, str) and len(val) > 3:
                        if any(kw in val.upper() for kw in ['MT ', 'GAS ', 'MV ', 'KM ', 'TB ', 'LCT ']):
                            return val.strip()

    for sheet_name in ['ME', 'ME ', 'AE', 'AE ']:
        if sheet_name in wb.sheetnames:
            ws = wb[sheet_name]
            for row in ws.iter_rows(max_row=3, values_only=True):
                for val in row:
                    if val and isinstance(val, str) and len(val) > 3:
                        if any(kw in val.upper() for kw in ['MT ', 'GAS ', 'MV ', 'KM ']):
                            return val.strip()

    # Fallback: clean up filename
    name = os.path.splitext(os.path.basename(filename))[0]
    for prefix in ['Summary_PMS_', 'PMS_PRIODE_MEI_', 'PMS_PERIODE_MEI_', 'PMS_PERIODE_', 'PMS_']:
        name = name.replace(prefix, '')
    return name.replace('_', ' ').strip()


def get_dashboard_data(wb):
    """Extract dashboard summary and component breakdown"""
    result = {
        'total_jobs': 0,
        'overdue_jobs': 0,
        'completed_jobs': 0,
        'overdue_pct': 0,
        'fleet_status': 'NO DATA',
        'report_date': None,
        'me': {'name': 'Main Engine', 'total': 0, 'overdue': 0,
               'completed': 0, 'pct': 0, 'status': 'NO DATA'},
        'ae': {'name': 'Auxiliary Engine', 'total': 0, 'overdue': 0,
               'completed': 0, 'pct': 0, 'status': 'NO DATA'},
        'components': []
    }

    for sheet_name in ['DASHBOARD', 'Dashboard']:
        if sheet_name not in wb.sheetnames:
            continue
        ws = wb[sheet_name]
        rows = list(ws.iter_rows(values_only=True))

        found_total = False
        for row in rows:
            # Detect report date
            for val in row:
                if hasattr(val, 'strftime') and isinstance(val, datetime) and val.year > 2020:
                    result['report_date'] = val.strftime('%d %B %Y')

            # Total summary row: first row with (int_total, int_overdue, int_completed, float_pct)
            # Must be integers for total/overdue/completed to distinguish from R/H rows
            if not found_total:
                vals = [v for v in row if v is not None]
                if len(vals) >= 4:
                    try:
                        v0, v1, v2, v3 = vals[0], vals[1], vals[2], vals[3]
                        if (isinstance(v0, int) and v0 > 10 and
                                isinstance(v1, int) and
                                isinstance(v2, int) and
                                isinstance(v3, (int, float)) and 0 <= float(v3) <= 1):
                            result['total_jobs'] = v0
                            result['overdue_jobs'] = v1
                            result['completed_jobs'] = v2
                            result['overdue_pct'] = round(float(v3) * 100, 1)
                            found_total = True
                    except Exception:
                        pass

            # Component breakdown (row[1] is integer row number 1-20)
            if len(row) > 8 and isinstance(row[1], int) and 1 <= row[1] <= 20:
                try:
                    comp_name = row[2]
                    total = row[4]
                    overdue = row[5]
                    completed = row[6]
                    pct = row[7]
                    status = row[8]

                    if comp_name and isinstance(total, (int, float)):
                        pct_val = round(float(pct) * 100, 1) if isinstance(pct, (int, float)) else 0
                        comp = {
                            'name': str(comp_name).strip(),
                            'total': int(total),
                            'overdue': int(overdue) if isinstance(overdue, (int, float)) else 0,
                            'completed': int(completed) if isinstance(completed, (int, float)) else 0,
                            'pct': pct_val,
                            'status': str(status) if status else 'NO DATA'
                        }
                        result['components'].append(comp)

                        name_lower = str(comp_name).lower()
                        if 'main' in name_lower and 'engine' in name_lower:
                            result['me'] = comp
                        elif 'auxiliary' in name_lower or 'aux' in name_lower:
                            result['ae'] = comp
                except Exception:
                    pass

        # Determine overall fleet status from overdue %
        pct = result['overdue_pct']
        total = result['total_jobs']
        if total == 0:
            result['fleet_status'] = 'NO DATA'
        elif pct <= 6:
            result['fleet_status'] = 'OK'
        elif pct <= 15:
            result['fleet_status'] = 'WARNING'
        else:
            result['fleet_status'] = 'CRITICAL'
        break

    return result


def get_me_rh_data(wb):
    """Get ME present, previous, and current-period running hours."""
    for sheet_name in ['ME', 'ME ']:
        if sheet_name not in wb.sheetnames:
            continue
        ws = wb[sheet_name]
        values = {'rh': None, 'prev_rh': None, 'this_month': None}

        for row in ws.iter_rows(max_row=8, values_only=True):
            label = next((v for v in row if isinstance(v, str) and v.strip()), '')
            label_upper = label.upper()
            number = next(
                (v for v in row[1:] if isinstance(v, (int, float))),
                None
            )

            if number is None:
                continue

            if 'PRESENT' in label_upper and ('R/H' in label_upper or 'RUNNING' in label_upper):
                values['rh'] = round(float(number), 1)
            elif ('THIS MONTH' in label_upper or 'IN THE MONTH' in label_upper):
                values['this_month'] = round(float(number), 1)
            elif ('PREV' in label_upper or 'PREVIOUS' in label_upper):
                values['prev_rh'] = round(float(number), 1)

        if (values['this_month'] is None
                and values['rh'] is not None
                and values['prev_rh'] is not None
                and values['rh'] >= values['prev_rh']):
            values['this_month'] = round(values['rh'] - values['prev_rh'], 1)

        if values['rh'] is not None or values['this_month'] is not None:
            return values

    return {'rh': None, 'prev_rh': None, 'this_month': None}


def get_me_rh(wb):
    """Backward-compatible ME present running hours accessor."""
    return get_me_rh_data(wb)['rh']


def get_ae_rh(wb):
    """Get AE running hours per unit (AE#1, AE#2, AE#3)"""
    ae_rh = {}
    for sheet_name in ['AE', 'AE ']:
        if sheet_name not in wb.sheetnames:
            continue
        ws = wb[sheet_name]
        rows = list(ws.iter_rows(max_row=8, values_only=True))
        for row in rows:
            for v in row:
                if isinstance(v, str) and re.match(r'AE#\d+', v.strip()):
                    ae_no = v.strip()
                    rh = row[4] if len(row) > 4 else None
                    prev_rh = row[11] if len(row) > 11 else None
                    this_month = row[10] if len(row) > 10 else None
                    if isinstance(rh, (int, float)) and rh > 0:
                        tm = round(float(this_month), 1) if isinstance(this_month, (int, float)) and this_month > 0 else None
                        ae_rh[ae_no] = {
                            'rh': round(float(rh), 1),
                            'prev_rh': round(float(prev_rh), 1) if isinstance(prev_rh, (int, float)) else None,
                            'this_month': tm
                        }
        break
    return ae_rh


def get_ae_section_number(row, fallback_number):
    """Detect the AE unit number from a diesel-generator section header."""
    if len(row) <= 4 or str(row[0]).strip() != '02':
        return None

    desc = row[4]
    if not isinstance(desc, str) or 'DIESEL' not in desc.upper():
        return None

    match = re.search(r'(?:NO\.?|NUMBER|#)\s*(\d+)\b', desc, re.IGNORECASE)
    if match:
        return int(match.group(1))

    # Some workbooks identify the unit in component code 02.01.02.1, etc.
    if len(row) > 3 and str(row[3]).strip() not in ('', '0', 'None'):
        try:
            code_number = int(str(row[2]).strip())
            if code_number > 0:
                return code_number
        except (TypeError, ValueError):
            pass

    return fallback_number


def get_overdue_from_sheet(ws, is_ae=False):
    """
    Extract all overdue maintenance items from ME or AE sheet.
    Overdue = negative R/H since last done (col index 9).
    Returns (grouped_list, total_count).
    """
    all_rows = list(ws.iter_rows(values_only=True))
    all_overdue = []
    current_ae = None
    ae_counter = 0

    for row in all_rows[14:]:
        if not any(v is not None for v in row[:12]):
            continue

        if is_ae:
            ae_number = get_ae_section_number(row, ae_counter + 1)
            if ae_number is not None:
                ae_counter = max(ae_counter, ae_number)
                current_ae = f'AE#{ae_number}'

        desc = row[4] if len(row) > 4 and row[4] else ''
        rh_since = row[9] if len(row) > 9 else None
        interval = row[8] if len(row) > 8 else None

        if (isinstance(rh_since, (int, float)) and rh_since < 0
                and desc and isinstance(desc, str)
                and desc.strip() and len(desc.strip()) > 2
                and 'RUNNING HRS' not in desc.upper()):

            # Format interval
            if isinstance(interval, (int, float)):
                interval_str = f"{int(interval):,} RH"
            elif hasattr(interval, 'strftime'):
                interval_str = f"Bulanan"
            else:
                interval_str = str(interval) if interval else "—"

            all_overdue.append({
                'desc': desc.strip(),
                'ae': current_ae,
                'interval': interval_str,
                'overdue_by': round(abs(rh_since), 1)
            })

    # Group items with same base description (strip trailing digit)
    groups = defaultdict(lambda: {
        'count': 0, 'ae': None, 'interval': None,
        'max_overdue': 0, 'min_overdue': float('inf'),
        'base_desc': ''
    })
    for item in all_overdue:
        base = re.sub(r'\s+\d+\s*$', '', item['desc']).strip()
        key = (base, item['ae'])
        g = groups[key]
        g['count'] += 1
        g['ae'] = item['ae']
        g['interval'] = item['interval']
        g['base_desc'] = base
        g['max_overdue'] = max(g['max_overdue'], item['overdue_by'])
        g['min_overdue'] = min(g['min_overdue'], item['overdue_by'])

    grouped = []
    for key, g in groups.items():
        grouped.append({
            'desc': g['base_desc'],
            'ae': g['ae'],
            'count': g['count'],
            'interval': g['interval'],
            'max_overdue': g['max_overdue'],
            'min_overdue': g['min_overdue'] if g['min_overdue'] != float('inf') else g['max_overdue']
        })
    grouped.sort(key=lambda x: x['max_overdue'], reverse=True)

    return grouped, len(all_overdue)


def process_pms_files(file_paths, period, notes=''):
    """
    Process a list of PMS Excel file paths for a given period.
    Returns a structured dict with all vessel data.
    """
    vessels = []

    for fpath in sorted(file_paths, key=lambda f: os.path.basename(f)):
        try:
            wb = load_workbook(fpath, read_only=True, data_only=True)

            vessel_name = detect_vessel_name(wb, fpath)
            dashboard = get_dashboard_data(wb)
            ae_rh = get_ae_rh(wb)
            me_rh_data = get_me_rh_data(wb)
            me_rh = me_rh_data['rh']

            # ME overdue items
            me_overdue_grouped, me_overdue_count = [], 0
            for sn in ['ME', 'ME ']:
                if sn in wb.sheetnames:
                    me_overdue_grouped, me_overdue_count = get_overdue_from_sheet(wb[sn], is_ae=False)
                    break

            # AE overdue items
            ae_overdue_grouped, ae_overdue_count = [], 0
            for sn in ['AE', 'AE ']:
                if sn in wb.sheetnames:
                    ae_overdue_grouped, ae_overdue_count = get_overdue_from_sheet(wb[sn], is_ae=True)
                    break

            wb.close()

            # Count active AE units (RH > 0)
            active_ae = {k: v for k, v in ae_rh.items() if v.get('rh', 0) > 0}

            vessels.append({
                'name': vessel_name,
                'filename': os.path.basename(fpath),
                'dashboard': dashboard,
                'me_rh': me_rh,
                'me_period_rh': me_rh_data['this_month'],
                'ae_rh': ae_rh,
                'ae_active_count': len(active_ae),
                'me_overdue': me_overdue_grouped,
                'me_overdue_count': me_overdue_count,
                'ae_overdue': ae_overdue_grouped,
                'ae_overdue_count': ae_overdue_count,
                'error': None
            })

        except Exception as e:
            empty_comp = {'name': '', 'total': 0, 'overdue': 0,
                          'completed': 0, 'pct': 0, 'status': 'ERROR'}
            vessels.append({
                'name': os.path.basename(fpath).replace('.xlsx', ''),
                'filename': os.path.basename(fpath),
                'error': str(e),
                'dashboard': {
                    'total_jobs': 0, 'overdue_jobs': 0, 'completed_jobs': 0,
                    'overdue_pct': 0, 'fleet_status': 'ERROR',
                    'report_date': None,
                    'me': dict(empty_comp, name='Main Engine'),
                    'ae': dict(empty_comp, name='Auxiliary Engine'),
                    'components': []
                },
                'me_rh': None, 'me_period_rh': None, 'ae_rh': {}, 'ae_active_count': 0,
                'me_overdue': [], 'me_overdue_count': 0,
                'ae_overdue': [], 'ae_overdue_count': 0
            })

    # Sort: CRITICAL first, then WARNING, OK, NO DATA, ERROR
    order = {'CRITICAL': 0, 'WARNING': 1, 'OK': 2, 'NO DATA': 3, 'ERROR': 4}
    vessels.sort(key=lambda v: order.get(v['dashboard'].get('fleet_status', 'NO DATA'), 5))

    # Fleet-wide totals (ME+AE only for focused view)
    total_jobs = sum(v['dashboard'].get('total_jobs', 0) for v in vessels)
    total_overdue = sum(v['dashboard'].get('overdue_jobs', 0) for v in vessels)
    total_completed = sum(v['dashboard'].get('completed_jobs', 0) for v in vessels)

    try:
        dt = datetime.strptime(period, '%Y-%m')
        period_display = dt.strftime('%B %Y')
    except ValueError:
        period_display = period

    return {
        'period': period,
        'period_display': period_display,
        'vessel_count': len(vessels),
        'total_jobs': total_jobs,
        'total_overdue': total_overdue,
        'total_completed': total_completed,
        'notes': notes,
        'vessels': vessels,
        'created_at': datetime.now().strftime('%d %B %Y, %H:%M'),
        'critical_count': sum(1 for v in vessels if v['dashboard'].get('fleet_status') == 'CRITICAL'),
        'warning_count': sum(1 for v in vessels if v['dashboard'].get('fleet_status') == 'WARNING'),
        'ok_count': sum(1 for v in vessels if v['dashboard'].get('fleet_status') == 'OK'),
        'me_total_overdue': sum(v.get('me_overdue_count', 0) for v in vessels),
        'ae_total_overdue': sum(v.get('ae_overdue_count', 0) for v in vessels),
    }
