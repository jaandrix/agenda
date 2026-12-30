"""Documento de prueba grande e inventado para el recorrido de la app de iPhone (RecorridoUITests, workflow ios-capturas.yml).
Parte de demo-portada.json y le añade lo que tiene una cuenta con un par de años de uso. Uso: py pruebas/ios_demo_grande.py salida.json"""
import datetime
import json
import os
import random
import sys

random.seed(7)
aqui = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(aqui, '../ios/BitacoraApp/BitacoraNativeUITests/demo-portada.json'), encoding='utf-8'))
# La prueba corre las fechas para que el 17-12-2026 sea hoy.
hoy = datetime.date(2026, 12, 17)
dia = lambda n: (hoy + datetime.timedelta(days=n)).isoformat()
e = d['entries']
tipos = ['social', 'cine', 'futbol', 'concierto', 'cita', 'cena']
for n in range(420):
    e.append({'id': f'gr_e{n}', 'type': 'event', 'eventType': tipos[n % 6], 'title': f'Plan número {n} con la gente', 'date': dia(n % 300 - 200),
              'time': f'{9 + n % 13:02d}:{n % 4 * 15:02d}', 'place': f'Sitio {n % 30}', 'notes': 'Llevar lo de siempre.'})
for n in range(80):
    e.append({'id': f'gr_b{n}', 'type': 'birthday', 'title': f'Persona {n}', 'birthDate': f'19{70 + n % 30}-{n % 12 + 1:02d}-{n % 28 + 1:02d}'})
for n in range(16):
    e.append({'id': f'gr_s{n}', 'type': 'subscription', 'title': f'Servicio {n}', 'amount': 4.99 + n, 'renewalDay': n % 28 + 1, 'active': True})
ocio = [('book', 'author'), ('movie', 'director'), ('series', 'platform'), ('game', 'platform')]
for n in range(160):
    t, k = ocio[n % 4]
    e.append({'id': f'gr_o{n}', 'type': t, 'title': f'Título {n}', k: f'Autoría {n % 20}', 'status': ['pending', 'in_progress', 'completed'][n % 3],
              'rating': n % 6, 'date': dia(-n), 'tags': ['ocio', f'grupo{n % 5}']})
for n in range(8):
    e.append({'id': f'gr_v{n}', 'type': 'travel', 'title': f'Viaje {n}', 'destination': f'Ciudad {n}', 'startDate': dia(n * 40 - 160), 'endDate': dia(n * 40 - 156)})
    e.append({'id': f'gr_p{n}', 'type': 'project', 'title': f'Proyecto {n}', 'status': 'in_progress', 'notes': 'Descripción del proyecto.',
              'tareas': [{'id': f'gr_p{n}_{i}', 'texto': f'Paso {i}', 'estado': ['pendiente', 'curso', 'hecha'][i % 3]} for i in range(8)]})
    e.append({'id': f'gr_g{n}', 'type': 'goal', 'title': f'Objetivo {n}', 'targetValue': 100, 'currentValue': n * 10, 'unit': 'páginas', 'status': 'active'})
    e.append({'id': f'gr_d{n}', 'type': 'document', 'title': f'Ficha {n}', 'notes': 'Papel de prueba.', 'date': dia(-n), 'carpeta': ['Casa', 'Coche'][n % 2]})
cats = [c['id'] for c in d['financePro']['categories']]
cuentas = list(d['financePro']['accounts'])
for n in range(2500):
    ingreso = n % 40 == 0
    d['financePro']['transactions'].append({'id': f'gr_t{n}', 'date': dia(-(n * 600 // 2500)), 'account': cuentas[n % 3], 'type': 'income' if ingreso else 'expense',
                                            'amount': round(random.uniform(600, 900) if ingreso else random.uniform(1, 22), 2), 'category': cats[n % len(cats)],
                                            'note': f'Compra {n % 140}', 'banco': f'COMPRA TARJ {n % 140}', 'claveImport': f'k{n}'})
dias = d['dayPlanner']['days']
for k in range(-120, 25):
    dias.setdefault(dia(k), []).extend({'id': f'gr_pl{k}_{i}', 'title': f'Tarea {i} del día', 'time': f'{9 + i * 2:02d}:00' if i % 2 == 0 else '', 'notes': '',
                                        'done': k < 0} for i in range(5))
d['dayPlanner']['backlog'].extend({'id': f'gr_bl{n}', 'title': f'Pendiente sin día {n}', 'notes': '', 'done': False} for n in range(25))
d['recurringTasks'].extend({'id': f'gr_r{n}', 'texto': f'Recurrente {n}', 'activo': True, 'frecuencia': 'diaria', 'completadas': {}} for n in range(8))
d['habits'].extend({'id': f'gr_h{n}', 'texto': f'Rutina {n}', 'activo': True, 'momento': ['manana', 'tarde', 'noche'][n % 3],
                    'completadas': {dia(-j): True for j in range(1, 200) if (j + n) % 3}} for n in range(9))
d['notes'].extend({'id': f'gr_n{n}', 'date': dia(-n), 'content': f'Nota {n}. ' + 'Texto de la nota para que ocupe. ' * 12, 'createdAt': dia(-n) + 'T10:00:00.000Z'} for n in range(180))
d['links'].extend({'id': f'gr_l{n}', 'title': f'Enlace {n}', 'url': f'https://ejemplo.invalid/{n}', 'favorito': n % 9 == 0} for n in range(60))
d['pedidos'].extend({'id': f'gr_pe{n}', 'nombre': f'Pedido {n}', 'tienda': 'Tienda', 'estado': ['preparando', 'enviado', 'entregado'][n % 3], 'creado': dia(-n)} for n in range(9))
d['listaCompra'] = {'actual': 'gr_l', 'listas': [{'id': 'gr_l', 'nombre': 'Semana', 'items': [{'id': f'gr_i{n}', 'texto': ['Leche', 'Tomates', 'Pan', 'Arroz'][n % 4] + f' {n}', 'hecho': n % 5 == 0} for n in range(45)]}],
                    'historial': [], 'recetas': [{'id': f'gr_rc{n}', 'nombre': f'Receta {n}', 'raciones': 2, 'ingredientes': [{'texto': 'Arroz', 'cantidad': '1'}], 'pasos': ['Cocer.'], 'notas': ''} for n in range(12)],
                    'aprendido': {}, 'frecuentes': {}}
d['perfilPersonal'] = {'personas': [{'id': f'gr_pp{n}', 'nombre': f'Persona {n}'} for n in range(12)]}
vistas = ['compra', 'actualizaciones', 'transporte', 'projects', 'links', 'tags', 'graph', 'collectibles', 'profesorado', 'studies', 'work', 'estudiar']
d['apartadosConfig'] = {'perfil': 'ambos', 'opcionales': {v: True for v in vistas}}
json.dump(d, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False)
print(os.path.getsize(sys.argv[1]) // 1024, 'KB')
