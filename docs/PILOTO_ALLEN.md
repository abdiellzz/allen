# Validación del aprendizaje y los costos

La propuesta de ALLEN es que el estudiante sepa qué repasar, por qué y cuándo
volver a intentarlo. Probar primero una materia y un grado. Los resultados
de un piloto no prueban eficacia general ni constituyen notas oficiales.

## Dos ofertas que deben validarse por separado

- **Instituciones (B2B)**. Proponer un piloto acompañado por un docente, con
  precio mensual por institución según alumnos activos y soporte. Medir tiempo
  de preparación por actividad, uso semanal y decisión de renovación. No vender
  todavía aulas compartidas ni gestión de grupos entre cuentas.
- **Familias (B2C)**. Evaluar una suscripción individual para prácticas y repaso.
  Medir cuántos participantes terminan la primera práctica, regresan entre los
  días 7 y 13 y deciden pagar. Separar interés declarado de pagos efectivos.

Antes del piloto, acordar permisos, plazo de conservación y criterios de éxito.
Comparar una prueba inicial con ejercicios equivalentes inéditos al final y
una semana después. Registrar el tamaño de cada cohorte y abandonos. Usar
conteos agregados, sin nombres ni conversaciones. Detener el piloto ante una
pérdida de datos o una mezcla de perfiles. No prometer mejoras antes de medirlas.

## Cálculo mensual

Ejecutar `python -m tools.pilot_economics --help`. Usar una sola moneda.
Indicar B2B o B2C, clientes de pago (--accounts), estudiantes activos
(--learners), tarifa neta por cliente (--price), infraestructura y equipo
(--fixed), uso medio de cómputo, almacenamiento e IA por alumno (--per-learner)
y soporte y comisiones por cliente (--per-account). Incluir usuarios gratuitos
en los costos. Conservar las fuentes y marcar las estimaciones como hipótesis.

El punto de equilibrio supone la misma proporción de alumnos por cliente y
costos unitarios constantes. Un valor nulo indica que el margen de contribución
no es positivo. El cálculo no activa compras ni acredita demanda.

## Soporte y operación

Registrar hora, pantalla, tipo de fallo y versión. Nunca pedir tokens, claves,
conversaciones ni bases reales. Si falla el guardado, comprobar el estado antes
de repetir la acción. La copia remota cifrada sigue siendo la fuente persistente.
Los snapshots de recuperación en el entorno temporal no son backups duraderos.
Probar restauración en un entorno aislado antes de comprometer plazos de recuperación.
