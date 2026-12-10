import json
d = json.load(open('/tmp/hoplite/acu/hardware/acu-s3/emc/C/immunity/out/rf_immunity.json'))
rows = d['rows']
print(d['status']['cases_missing'], d['extra']['currents'] and {k: (round(v['min'], 1), round(v['max'], 1)) for k, v in d['extra']['currents'].items()})
print(d['status']['emf_crest_check'])
for t in ('radiated', 'conducted'):
    print('==', t, 'E-P worst per port (margin_dB ascending, first 2 rows) and ISNS2/IN_MUX')
    ports = sorted({r['port'] for r in rows})
    for p in ports:
        rs = sorted([r for r in rows if r['test'] == t and r['variant'] == 'E-P' and r['port'] == p and r['margin_dB'] is not None], key=lambda r: r['margin_dB'])
        for r in rs[:2]:
            print(p, '|', r['victim'], r['f_worst_MHz'], 'I', r['I_cm_mA_rms'], 'lvl', '%.4g' % r['level_crest'], r['unit'], 'thr', '%.4g' % r['threshold'], 'm', r['margin_dB'], r['status'])
    for v in ('ISNS2', 'IN_MUX'):
        rs = sorted([r for r in rows if r['test'] == t and r['variant'] == 'E-P' and r['victim'] == v], key=lambda r: -r['level_crest'])
        for r in rs[:3]:
            print(v, r['port'], r['f_worst_MHz'], '%.4g mV' % (r['level_crest'] * 1e3), 'rms %.4g mV' % (r['level_rms'] * 1e3), 'm', r['margin_dB'], 'vs25', round(20 * __import__('math').log10(0.025 / r['level_crest']), 2))
