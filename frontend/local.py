"""Servidor de desarrollo local. Ejecutar desde frontend con Python 3.11+."""
from dataclasses import replace
from decimal import Decimal
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import sys

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT.parent))
from backend.rendei import load_project, simulate, to_payload

BASE = load_project()
def evaluate(form):
    def num(key, default):
        raw = str(form.get(key, default))
        if len(raw)>14 or not raw.replace('.', '', 1).isdigit():
            raise ValueError('Revisa los campos numéricos.')
        value = Decimal(raw)
        if value > 10000000:
            raise ValueError('Reduce los importes o cantidades.')
        return value
    def integer(key, default):
        n = num(key, default)
        if int(n)!=n:
            raise ValueError('Indica un número entero de piezas o lotes.')
        return int(n)
    pieces = integer('pieces', 4)
    batches = integer('batches', 5)
    if not pieces or not batches:
        raise ValueError('Usa al menos una pieza y un lote.')
    product = replace(BASE.product, diameter_cm=num('size',10),pieces_per_batch=pieces,
                      batches_per_month=batches,units_sold=pieces*batches)
    costs = replace(BASE.costs, hours=num('hours',2),hourly_rate=num('wage',80),
                    electricity=num('energy',40),monthly_fixed=num('fixed',200))
    materials=tuple(replace(m,usage=num('use_'+m.id,m.usage)) for m in BASE.materials)
    suppliers=[]
    for supplier in BASE.suppliers:
        offers=[]
        for offer in supplier.offers:
            suffix = supplier.id+'_'+offer.material_id
            qty=num('pack_'+suffix,offer.quantity)
            edited=offer.resize(qty,offer.unit) if qty!=offer.quantity else offer
            key='price_'+suffix
            if key in form:
                edited=replace(edited,custom_price=None if form[key]=='' else num(key,0))
            offers.append(edited)
        suppliers.append(replace(supplier,offers=tuple(offers),shipping=num('ship_'+supplier.id,supplier.shipping)))
    project=replace(BASE,product=product,costs=costs,materials=materials,suppliers=tuple(suppliers),
                    supplier_id=form.get('supplier','A'),target_margin=num('margin',20),budget=num('budget',800))
    result = simulate(project,discount=num('discount',0))
    if not result.original.monthly:
        raise ValueError('Revisa si hay un envío sin importe de compra para distribuir.')
    return to_payload(result)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw):
        super().__init__(*args,directory=str(ROOT/'dist'),**kw)

    def list_directory(self, path):
        self.send_error(404)

    def do_POST(self):
        if self.path!='/api/simular' or self.headers.get_content_type()!='application/json':
            return self.send_error(400)
        try:
            length=int(self.headers.get('Content-Length',0))
            if not 0<length<32768:
                raise ValueError('Tamaño de solicitud inválido.')
            fields=json.loads(self.rfile.read(length))
            if not isinstance(fields,dict):
                raise ValueError('Datos inválidos.')
            body=evaluate(fields)
            status=200
        except (ValueError,ArithmeticError,TypeError,KeyError) as exc:
            body={'error':str(exc)}
            status=422
        raw=json.dumps(body,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type','application/json; charset=utf-8')
        self.send_header('Content-Length',str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

if __name__=='__main__':
    if not (ROOT/'dist/index.html').is_file():
        sys.exit('Primero ejecuta npm.cmd run build en frontend.')
    print('Rendei en http://127.0.0.1:8765',flush=True)
    ThreadingHTTPServer(('127.0.0.1',8765), Handler).serve_forever()
