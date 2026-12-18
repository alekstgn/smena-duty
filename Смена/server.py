"""Локальный учебный сайт. Python 3, только стандартная библиотека."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from html import escape
import json
BASE=Path(__file__).resolve().parent
STYLE="""*{box-sizing:border-box}body{margin:0;background:#f5f2ec;color:#21362e;font:19px/1.5 Arial,sans-serif}header{padding:26px 7%;border-bottom:1px solid #d3d9cf;display:flex;justify-content:space-between}main{max-width:1200px;padding:45px 30px;margin:auto}h1{font-size:50px;letter-spacing:-2px;margin:10px 0 18px}h2{font-size:30px;margin:0 0 12px}small{font-size:14px;letter-spacing:2px;text-transform:uppercase;color:#617269}.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin:35px 0}article{padding:30px;border:1px solid #c5cec3;border-radius:15px;background:#fff}strong{font-size:40px;letter-spacing:-1px}.price span{font-size:18px}a{color:#205c42;text-underline-offset:4px}a:focus-visible{outline:3px solid #9c54c6}.chip{display:inline-block;background:#dce9dc;padding:5px 12px;border-radius:20px;font-size:15px}.off{background:#f1dfdc}.meta{max-width:760px;color:#51645b}.detail{max-width:800px}dl{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #d3d9cf}dt,dd{padding:15px 0;margin:0;border-bottom:1px solid #d3d9cf}footer{margin-top:40px;color:#617269;font-size:15px}@media(max-width:700px){.grid{grid-template-columns:1fr}h1{font-size:34px}header{display:block}}"""
def card(x):
 if x['status']!='ok':return f'<article><small>Источник недоступен</small><h2>{escape(x["name"])}</h2><p>Не удалось загрузить тариф.</p><a href="/sources/{x["id"]}">Открыть источник</a></article>'
 avail='Места есть' if x['available'] else 'Мест нет'
 return f'<article><small>Рабочее место на день</small><h2>{escape(x["name"])}</h2><p class="price"><strong>{x["price"]:,}</strong> <span>₽ / день</span></p><p class="chip {"off" if not x["available"] else ""}">{avail}</p><p>{escape(x["hours"])}</p><a href="/sources/{x["id"]}">Посмотреть тариф →</a></article>'.replace(',',' ')
def page(body):return '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Смена — учебные источники</title><style>'+STYLE+'</style><header><b>СМЕНА / РАБОТА В ГОРОДЕ</b><span>Учебный сайт · вымышленные данные</span></header><main>'+body+'<footer>Это учебные данные. Бронирования и платежей нет. Источник обновляется из current.json.</footer></main></html>'
class Handler(BaseHTTPRequestHandler):
 def do_GET(self):
  try: data=json.loads((BASE/'current.json').read_text('utf-8-sig'))
  except (OSError,ValueError):self.reply(500,page('<h1>Ошибка учебного источника</h1><p>Проверьте current.json.</p>'));return
  route=self.path.split('?')[0]
  if route=='/':self.reply(200,page('<small>Для выездной команды</small><h1>Где поработаем сегодня?</h1><p class="meta">Сравните одно рабочее место на день. Валюта, единица тарифа и наличие мест указаны на странице каждого источника.</p><div class="grid">'+''.join(card(x) for x in data['items'])+'</div>'));return
  x=next((x for x in data['items'] if route=='/sources/'+x['id']),None)
  if not x:self.reply(404,page('<h1>Страница не найдена</h1>'));return
  if x['status']!='ok':self.reply(503,page('<small>Учебная имитация сбоя</small><h1>'+escape(x['name'])+'</h1><p>Тариф временно недоступен. Цена и наличие не подтверждены.</p><a href="/">Вернуться к списку</a>'));return
  self.reply(200,page('<div class="detail"><a href="/">← Все площадки</a><h1>'+escape(x['name'])+'</h1>'+card(x)+'<dl><dt>ID источника</dt><dd>'+x['id']+'</dd><dt>Валюта</dt><dd>RUB — российский рубль</dd><dt>Единица</dt><dd>Одно место на один день</dd><dt>Что входит</dt><dd>Рабочее место, Wi-Fi, вода</dd></dl></div>'))
 def reply(self,code,body):
  b=body.encode('utf8');self.send_response(code);self.send_header('Content-Type','text/html; charset=utf-8');self.send_header('Cache-Control','no-store');self.send_header('Content-Length',str(len(b)));self.end_headers();self.wfile.write(b)
 def log_message(self,*a):pass
if __name__=='__main__':
 print('Учебный сайт: http://127.0.0.1:8765',flush=True)
 ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()
