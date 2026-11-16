"""Empaquetado POSIX solicitado por la guía. Nunca incluye .env ni credenciales."""
import pathlib
import sys
import zipfile

stage = pathlib.Path(sys.argv[1]).resolve()
output = pathlib.Path(sys.argv[2]).resolve()
if not (stage / 'dist' / 'main.js').is_file():
    raise SystemExit('Staging sin backend compilado')
output.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    for file in sorted(stage.rglob('*')):
        if not file.is_file():
            continue
        relative = file.relative_to(stage)
        # Los paquetes pueden tener .env.example; tampoco se incluyen.
        if any(p.startswith('.env') for p in relative.parts):
            continue
        archive.write(file, relative.as_posix())
with zipfile.ZipFile(output) as archive:
    names = archive.namelist()
    assert all('\\' not in name and not name.startswith('/') for name in names)
    assert 'dist/main.js' in names
    assert 'contracts/canonical/rda2-v2.2.0/alojamientos-openapi-v2.yaml' in names
print('ZIP verificado:', output, '(' + str(len(names)) + ' archivos)')
