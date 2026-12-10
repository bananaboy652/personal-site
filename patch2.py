p = '/tmp/hoplite/acu/hardware/acu-s3/emc/C/immunity/rf_immunity.py'
s = open(p).read()


def rep(a, b):
    global s
    assert a in s, a[:60]
    s = s.replace(a, b)


rep("                out['_I_COM'] = np.zeros(len(f_mhz), complex)\n",
    "                out['_I_COM'] = np.zeros(len(f_mhz), complex)\n                out['_ZIN'] = np.zeros(len(f_mhz), complex)\n")
rep("            for k in names:\n                out[k][i] = allv[k]\n",
    "            for k in names:\n                out[k][i] = allv[k]\n            out['_ZIN'][i] = np.mean(Vp)      # driving-point impedance of the pin network for 1 A of bundle current\n")
rep("def cdn_current(v_emf, f_c, fz, z):", "def cdn_current(v_emf, f_c, fz, z, z_in):")
rep("""    emission Z_cm and held at its end values outside the tabulated range (C-ASSUMED below 30 MHz).  Returns |I| in A rms, unmodulated.\"\"\"""",
    """    emission Z_cm and held at its end values outside the tabulated range (C-ASSUMED below 30 MHz); z_in = driving-point impedance of the
    connector pin network (series with Z_port, so a resonant pin network cannot be fed more than the source can deliver).  |I| in A rms.\"\"\"""")
rep("return v_emf / np.abs(R_CDN + R_AE + zr_ + 1j * zi_)", "return v_emf / np.abs(R_CDN + R_AE + zr_ + 1j * zi_ + z_in)")
rep("cdn_current(inp['v_emf'], f_c, *cab[name]['zcm'][zvar])", "cdn_current(inp['v_emf'], f_c, *cab[name]['zcm'][zvar], TR[name]['cond_M']['_ZIN'])")
rep("    I(f) = U0", "    I(f) = U0") if False else None
rep("Z_port(f) (EUT CM impedance of the port: Team C NEC\n    emission Z_cm of the selected route) -- Z_AE",
    "Z_port(f) (EUT CM impedance of the port: Team C NEC\n    emission Z_cm of the selected route) -- Z_in(f) (lumped connector pin network, rf_nets) -- Z_AE")
rep("I_cm(f) = U0 / (R_CDN + Z_AE + Z_port(f));", "I_cm(f) = U0 / (R_CDN + Z_AE + Z_port(f) + Z_in(f));")
open(p, 'w').write(s)
