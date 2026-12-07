#!/usr/bin/env python3
"""Adds/refreshes a strict Content-Security-Policy <meta> in public/index.html.
Run after every edit of the inline script:  python3 tools/csp.py
GitHub Pages cannot send headers, so the policy is delivered as a meta tag."""
import re,hashlib,base64,sys
p=sys.argv[1] if len(sys.argv)>1 else 'public/index.html'
s=open(p,encoding='utf-8').read()
s=re.sub(r'<meta http-equiv="Content-Security-Policy"[^>]*>\n?','',s)
scripts=re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>',s,re.S)
assert len(scripts)==1,'expected exactly one inline script, found %d'%len(scripts)
h=base64.b64encode(hashlib.sha256(scripts[0].encode('utf-8')).digest()).decode()
csp=("default-src 'none'; script-src 'sha256-%s' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; frame-src https://accounts.google.com/gsi/; "
 "font-src https://fonts.gstatic.com; img-src 'self' data: blob:; "
 "connect-src 'self' https://accounts.google.com/gsi/ https://www.googleapis.com https://api.frankfurter.app https://open.er-api.com https://api.coingecko.com https://finnhub.io https://api.anthropic.com https://corsproxy.io https://api.allorigins.win; "
 "manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'")%h
tag='<meta http-equiv="Content-Security-Policy" content="%s">\n'%csp
s=s.replace('<meta charset="utf-8">\n','<meta charset="utf-8">\n'+tag,1)
assert tag in s
open(p,'w',encoding='utf-8').write(s);print('CSP updated, script hash',h)
