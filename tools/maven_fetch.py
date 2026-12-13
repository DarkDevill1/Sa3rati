#!/usr/bin/env python3
"""Download Maven artifacts (+ transitive POM closure) into a local repo.
Java/Gradle cannot authenticate to the sandbox egress proxy, but Python can.
Usage: maven_fetch.py group:artifact:version [more...]"""
import os, re, sys, urllib.request, urllib.error
import xml.etree.ElementTree as ET

LOCAL = os.path.expanduser("~/workspace/sa3rati-apk/toolchain/local-maven")
REPOS = ["https://dl.google.com/dl/android/maven2",
         "https://repo.maven.apache.org/maven2",
         "https://plugins.gradle.org/m2"]
NS = {"m": "http://maven.apache.org/POM/4.0.0"}
opener = urllib.request.build_opener(urllib.request.ProxyHandler())

def fetch(url):
    try:
        with opener.open(url, timeout=60) as r:
            return r.read()
    except Exception:
        return None

def path_of(g, a, v, filename):
    return os.path.join(LOCAL, *g.split("."), a, v, filename)

def download(g, a, v, ext, classifier=None):
    fn = f"{a}-{v}" + (f"-{classifier}" if classifier else "") + f".{ext}"
    dest = path_of(g, a, v, fn)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    rel = "/".join(g.split(".")) + f"/{a}/{v}/{fn}"
    for repo in REPOS:
        data = fetch(f"{repo}/{rel}")
        if data:
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            with open(dest, "wb") as f:
                f.write(data)
            return dest
    return None

def text(el, tag):
    c = el.find(f"m:{tag}", NS)
    return c.text.strip() if c is not None and c.text else None

seen = set()
def process(g, a, v, depth=0):
    key = (g, a, v)
    if key in seen or depth > 12:
        return
    seen.add(key)
    pom_path = download(g, a, v, "pom")
    if not pom_path:
        print(f"MISS pom {g}:{a}:{v}")
        return
    download(g, a, v, "module")  # gradle metadata if present
    # artifact file: try aar then jar (packaging from pom)
    try:
        root = ET.parse(pom_path).getroot()
    except Exception as e:
        print(f"BAD pom {g}:{a}:{v}: {e}")
        return
    packaging = text(root, "packaging") or "jar"
    if packaging not in ("pom",):
        if not download(g, a, v, packaging if packaging in ("aar", "jar") else "jar"):
            download(g, a, v, "aar") or download(g, a, v, "jar")
    props = {}
    pel = root.find("m:properties", NS)
    if pel is not None:
        for c in pel:
            props[c.tag.split("}")[-1]] = c.text or ""
    props.update({"project.groupId": g, "project.version": v, "pom.groupId": g, "pom.version": v})
    def subst(s):
        if not s:
            return s
        for _ in range(5):
            m = re.search(r"\$\{([^}]+)\}", s)
            if not m:
                break
            s = s.replace(m.group(0), props.get(m.group(1), m.group(0)))
        return s
    # parent
    parent = root.find("m:parent", NS)
    parent_deps = {}
    if parent is not None:
        pg, pa, pv = text(parent, "groupId"), text(parent, "artifactId"), subst(text(parent, "version"))
        if pg and pa and pv:
            process(pg, pa, pv, depth + 1)
    # dependencyManagement (incl BOM imports)
    managed = {}
    dm = root.find("m:dependencyManagement/m:dependencies", NS)
    if dm is not None:
        for d in dm.findall("m:dependency", NS):
            dg, da, dv = subst(text(d, "groupId")), subst(text(d, "artifactId")), subst(text(d, "version"))
            scope, typ = text(d, "scope"), text(d, "type")
            if scope == "import" and typ == "pom" and dg and da and dv and "${" not in dv:
                process(dg, da, dv, depth + 1)
            if dg and da and dv:
                managed[(dg, da)] = dv
    deps = root.find("m:dependencies", NS)
    if deps is not None:
        for d in deps.findall("m:dependency", NS):
            dg, da = subst(text(d, "groupId")), subst(text(d, "artifactId"))
            dv = subst(text(d, "version")) or managed.get((dg, da))
            scope = text(d, "scope") or "compile"
            optional = text(d, "optional") == "true"
            if not dg or not da or not dv or "${" in dv or "[" in dv or "(" in dv:
                continue
            if scope in ("test", "provided", "system") or optional:
                continue
            process(dg, da, dv, depth + 1)

if __name__ == "__main__":
    for spec in sys.argv[1:]:
        g, a, v = spec.split(":")
        process(g, a, v)
    print(f"done, {len(seen)} artifacts processed")

def fetch_exact(local_path):
    """Download a file into local repo given its absolute local path."""
    rel = os.path.relpath(local_path, LOCAL)
    if os.path.exists(local_path) and os.path.getsize(local_path) > 0:
        return True
    for repo in REPOS:
        data = fetch(f"{repo}/{rel}")
        if data:
            os.makedirs(os.path.dirname(local_path), exist_ok=True)
            with open(local_path, "wb") as f:
                f.write(data)
            print(f"fetched {rel}")
            return True
    print(f"MISS exact {rel}")
    return False
