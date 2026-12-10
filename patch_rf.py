p = '/tmp/hoplite/acu/hardware/acu-s3/emc/C/immunity/rf_immunity.py'
s = open(p).read()


def rep(a, b):
    global s
    assert a in s, a[:60]
    s = s.replace(a, b)


rep("""One command reproduces everything: exports/immunity_rf.json, immunity/RF-IMMUNITY.md, immunity/plots/rf_*.png.
The cable_transfer path is the first argument (default: the Team C staging file) so the parent can re-run it on the final file and on
route 'd' (any emission variant 'plastic_<route>' found in the file is used for the Z_cm sensitivity of the conducted test).
""", """One command reproduces everything: immunity/out/rf_immunity.json and immunity/out/RF_IMMUNITY.md (written by rf_report.py).
The cable_transfer path is the first argument (default: exports/cable_transfer.json in the repository); --route selects the
emission variant whose Z_cm(f) is the EUT port impedance of the conducted test ('d' = plastic_annexD, 'a' = plastic_a, 'b' = plastic_b).
Radiated currents use immunity.single_cable only (the all_cables run is NOT validated and is not used for any headline number).

Conducted test equivalent circuit (IEC 61000-4-6, CDN injection; clause numbers to be re-checked against the licensed text):
    U0 (emf, 10 V rms unmodulated) -- R_CDN 150 ohm -- [CDN, <= 0.3 m cable] -- Z_port(f) (EUT CM impedance of the port: Team C NEC
    emission Z_cm of the selected route) -- Z_AE (return through the AE-side CDNs, 150 ohm) -- reference plane.
    I_cm(f) = U0 / (R_CDN + Z_AE + Z_port(f)); with Z_port = 0 this is the calibration current U0/300 = 33.3 mA (cl. 6.4.1 / Annex A,
    150 ohm source into the 150 ohm calibration load), kept as the upper-bound sensitivity.
  C-ASSUMED: Z_AE = 150 ohm (one AE return per CDN; more parallel returns are in conducted_sens); Z_port below 30 MHz (the lowest emission
    frequency in the file) is held at its 30 MHz complex value (conservative against the capacitive roll-off); the pin-network voltage per
    ampere comes from rf_nets with the port current entering the connector as a bundle current.
  Check: no conducted victim voltage may exceed the emf crest U0 * 1.8 * sqrt2 = 25.5 V (asserted in run()).
""")
rep("DEFAULT_CABLES = '/tmp/hoplite/teamC-staging/hardware/acu-s3/emc/C/exports/cable_transfer.json'",
    "DEFAULT_CABLES = os.path.join(EMC_C, 'exports', 'cable_transfer.json')\n"
    "ROUTE_VARIANT = {'d': 'plastic_annexD', 'a': 'plastic_a', 'b': 'plastic_b'}\n"
    "R_AE = 150.0                    # AE-side return (C-ASSUMED), IEC 61000-4-6 Z_ce 150 ohm")
rep("""    i_cdn = inp['v_emf'] / (2 * R_CDN)
    i_cdn_arr = np.full(len(f_c), i_cdn)
""", """    i_cdn = inp['v_emf'] / (R_CDN + R_AE)
    i_cdn_arr = np.full(len(f_c), i_cdn)
    zvar = ROUTE_VARIANT[args.route]
""")
rep("i_cdn_mA=i_cdn * 1e3, crest=CREST, K_AM=K_AM),",
    "i_cdn_mA=i_cdn * 1e3, crest=CREST, K_AM=K_AM,\n                           route=args.route, z_variant=zvar, emf_crest_V=inp['v_emf'] * CREST),")
rep("""            CUR[(test, variant, name)] = dict(f=f_c, I=i_cdn_arr, I_bound=i_cdn_arr, I_all=i_cdn_arr)
""", """            I_c = i_cdn_arr
            if name in cab and zvar in cab[name]['zcm']:
                I_c = cdn_current(inp['v_emf'], f_c, *cab[name]['zcm'][zvar])
            else:
                print('WARNING: no %s Z_cm for %s: conducted current held at the Z_port = 0 bound' % (zvar, name), flush=True)
            res['currents'].setdefault('conducted_I_mA_%s' % name, dict(min=float(I_c.min() * 1e3), max=float(I_c.max() * 1e3)))
            CUR[(test, variant, name)] = dict(f=f_c, I=I_c, I_bound=i_cdn_arr, I_all=I_c)
""")
rep("def voc_rad(f_mhz):", '''def cdn_current(v_emf, f_c, fz, z):
    """CDN source circuit (IEC 61000-4-6 cl. 6.2 / Annex A): I = U0 / (R_CDN + Z_AE + Z_port(f)).  Z_port is interpolated (re, im) from the
    emission Z_cm and held at its end values outside the tabulated range (C-ASSUMED below 30 MHz).  Returns |I| in A rms, unmodulated."""
    zr_ = np.interp(f_c, fz, z.real)
    zi_ = np.interp(f_c, fz, z.imag)
    return v_emf / np.abs(R_CDN + R_AE + zr_ + 1j * zi_)


def voc_rad(f_mhz):''')
rep("""    res['recommendations'] = recommendations(inp, cab, TF, TR, CUR, flux, nets)
""", """    res['recommendations'] = recommendations(inp, cab, TF, TR, CUR, flux, nets)
    emf_crest = inp['v_emf'] * CREST
    cv = [r for r in ROWS if r['test'] == 'conducted' and r['unit'] == 'V' and r['level_crest'] is not None]
    over = [(r['port'], r['victim'], r['level_crest']) for r in cv if r['level_crest'] > emf_crest]
    res['emf_crest_check'] = dict(emf_crest_V=emf_crest, max_conducted_level_crest_V=max(r['level_crest'] for r in cv), n_over=len(over))
    assert not over, 'conducted victim voltage above the emf crest %.2f V: %s' % (emf_crest, over[:6])
""")
rep("    base = inp['v_emf'] / (2 * R_CDN)\n", "    base = inp['v_emf'] / (R_CDN + R_AE)\n")
rep("    I = np.full(len(f_c), inp['v_emf'] / (2 * R_CDN))\n", "    I = np.full(len(f_c), inp['v_emf'] / (R_CDN + R_AE))\n")
rep("ap.add_argument('--no-plots', action='store_true')",
    "ap.add_argument('--no-plots', action='store_true')\n    ap.add_argument('--route', choices=sorted(ROUTE_VARIANT), default='d', help='emission variant for Z_port of the conducted test (d = plastic_annexD)')")
open(p, 'w').write(s)
