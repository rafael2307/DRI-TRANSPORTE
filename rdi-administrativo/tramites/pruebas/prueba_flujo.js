// Prueba de punta a punta: node rdi-administrativo/tramites/pruebas/prueba_flujo.js [carpeta_capturas]
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const os = require("os");

const URL_APP = "file://" + path.resolve(process.env.RUTA_APP || path.join(__dirname, "..", "index.html"));
const CAPTURAS = process.argv[2];
const PDF = path.join(os.tmpdir(), "soporte_prueba.pdf");
fs.writeFileSync(PDF, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");

let fallas = 0, total = 0;
function ok(cond, msg) { total++; if (cond) console.log("  ✔ " + msg); else { fallas++; console.log("  ✘ " + msg); } }
const fecha = dias => { const d = new Date(); d.setDate(d.getDate() + dias); return d.toISOString().slice(0, 10); };

const esperarTexto = (p, sel, texto) => p.locator(sel, { hasText: texto }).first().waitFor({ timeout: 5000 }).catch(() => {});

async function entrar(p, usuario, pin = "0000") {
  if (await p.locator("[data-accion=salir]").isVisible()) await p.click("[data-accion=salir]");
  await p.selectOption("#loginUsuario", usuario);
  await p.fill("#loginPin", pin);
  await p.click("#formLogin button");
}

async function confirmarPin(p, pin = "0000", motivo) {
  if (motivo) await p.fill("#dialogoForm textarea[name=motivo]", motivo);
  await p.fill("#dialogoForm input[name=pin]", pin);
  await p.click("#dialogoForm button[value=ok]");
}

async function cargarSoporte(p, nombre, { vence, runt } = {}) {
  const req = p.locator(".req", { hasText: nombre });
  const f = req.locator("form[data-req]");
  await f.locator("input[name=archivo]").setInputFiles(PDF);
  await f.locator("input[name=numero]").fill("123");
  if (vence) await f.locator("input[name=vencimiento]").fill(vence);
  if (runt) await f.locator("input[name=consultaRunt]").fill(runt);
  const viejo = await f.elementHandle();
  await f.locator("button").click();
  await p.waitForFunction(e => !e.isConnected, viejo);
  return p.locator(".req", { hasText: nombre }).locator(".chip").innerText();
}

async function llenarParte(p, parte, datos) {
  const f = p.locator(`form[data-parte=${parte}]`);
  for (const [k, v] of Object.entries(datos)) await f.locator(`input[name=${k}]`).fill(v);
  await f.locator("input[name=verificada]").check();
  await f.locator("button").click();
}

(async () => {
  const navegador = await chromium.launch();
  const p = await navegador.newPage({ viewport: { width: 1280, height: 900 } });
  const errores = [];
  p.on("pageerror", e => errores.push(e.message + " @ " + (e.stack || "").split("\n").slice(0, 3).join(" ")));
  await p.addInitScript(() => { window.print = () => { window.__impreso = true; }; });
  // Sin acceso al CDN (p. ej. en CI): LIBS_LOCALES apunta a node_modules con html2pdf.js y qrcodejs.
  const libs = process.env.LIBS_LOCALES;
  if (libs) {
    await p.route("https://cdnjs.cloudflare.com/**", r => {
      const u = r.request().url();
      const archivo = u.includes("html2pdf") ? "html2pdf.js/dist/html2pdf.bundle.min.js" : u.includes("qrcode") ? "qrcodejs/qrcode.min.js" : null;
      return archivo ? r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(libs, archivo)) }) : r.abort();
    });
    await p.route("https://fonts.googleapis.com/**", r => r.fulfill({ contentType: "text/css", body: "" }));
  }
  await p.goto(URL_APP);

  console.log("Ingreso");
  await p.selectOption("#loginUsuario", "rafael");
  await p.fill("#loginPin", "9999");
  await p.click("#formLogin button");
  ok(await p.locator("#loginError").isVisible(), "PIN incorrecto es rechazado");
  await entrar(p, "rafael");
  ok(await p.locator("#usuarioNombre").innerText() === "Rafael Martínez", "Rafael entra con el PIN inicial");

  console.log("Radicar renovación de tarjeta de operación");
  await p.click("nav [data-vista=nuevo]");
  await p.selectOption("select[name=tipoId]", "renovacion_to");
  await p.fill("input[name=placa]", "TL683");
  await p.click("#formNuevo button.primario");
  ok(await p.locator("#nuevoError").isVisible(), "Placa inválida es rechazada");
  await p.fill("input[name=placa]", "tlu683");
  await p.click("#formNuevo button.primario");
  ok((await p.locator("main h1").first().innerText()).includes("TLU-683"), "Placa normalizada a TLU-683");
  ok(await p.locator("[data-accion=enviar-revision]").isDisabled(), "No se puede enviar sin requisitos");

  console.log("Datos del propietario");
  await llenarParte(p, "propietario", { documento: "12345678", nombre: '<img src=x onerror="window.__xss=1">Juan Pérez', celular: "3001234567", direccion: "Calle 1 # 2-3" });
  ok(!(await p.evaluate(() => window.__xss)), "Texto con HTML no se ejecuta");
  ok((await p.locator("form[data-parte=propietario]").locator("..").locator(".chip").innerText()).includes("verificados"), "Propietario queda verificado");

  console.log("Soportes y vigencias");
  ok((await cargarSoporte(p, "SOAT vigente", { vence: fecha(-3), runt: fecha(0) })).includes("Vencido"), "SOAT vencido queda en rojo");
  for (const n of ["Solicitud de renovación", "Licencia de tránsito", "Tarjeta de operación anterior", "Cédula del propietario"]) await cargarSoporte(p, n);
  ok((await cargarSoporte(p, "Revisión técnico-mecánica", { vence: fecha(20), runt: fecha(0) })).includes("Vence en 20"), "RTM que vence en 20 días queda en amarillo");
  ok((await cargarSoporte(p, "(RCC)", { vence: fecha(200) })).includes("Vigente"), "Póliza RCC vigente en verde");
  await cargarSoporte(p, "(RCE)", { vence: fecha(200) });
  await cargarSoporte(p, "Contrato de vinculación", { vence: fecha(365) });
  ok(await p.locator("[data-accion=enviar-revision]").isDisabled(), "SOAT vencido y falta paz y salvo: bloqueado");
  ok((await cargarSoporte(p, "SOAT vigente", { vence: fecha(300), runt: fecha(0) })).includes("Vigente"), "SOAT renovado pasa a verde");
  ok(await p.locator("[data-accion=enviar-revision]").isDisabled(), "Sigue bloqueado sin paz y salvo");
  const numeroRenovacion = (await p.locator("main .muted.chico").first().innerText()).split(" · ")[0];

  console.log("Paz y salvo FR-GH-18");
  await p.click("[data-accion=crear-pys]");
  ok((await p.locator("main h1").first().innerText()).includes("Paz y salvo"), "Se radica el paz y salvo para la misma placa");
  for (const c of await p.locator("[data-verificar]").all()) { await c.check(); }
  await p.click("[data-accion=enviar-revision]");
  ok((await p.locator(".paso.actual").innerText()) === "En revisión", "Paz y salvo enviado a aprobación");

  await entrar(p, "operativo");
  await p.click(`tr[data-abrir]:has-text("Paz y salvo")`);
  ok(await p.locator("[data-accion=aprobar]").count() === 0, "El operativo no puede aprobar");

  await entrar(p, "diana");
  ok((await p.locator("main .aviso").first().innerText()).includes("esperando su aprobación"), "Diana ve el aviso de pendientes");
  await p.click(`tr[data-abrir]:has-text("Paz y salvo")`);
  await p.click("[data-accion=aprobar]");
  await confirmarPin(p, "1111");
  ok((await p.locator(".paso.actual").innerText()) === "En revisión", "PIN equivocado no aprueba");
  await p.click("[data-accion=aprobar]");
  await confirmarPin(p);
  await esperarTexto(p, ".aviso.ok", "Diana");
  ok((await p.locator(".aviso.ok").innerText()).includes("Diana Celedón"), "Diana aprueba y legaliza");
  await p.click("[data-accion=imprimir]");
  const doc = await p.locator("#impresion").innerText();
  ok(doc.includes("1041") && doc.includes("TLU-683") && doc.includes("PAZ Y SALVO"), "Paz y salvo impreso con consecutivo 1041 y placa");
  await p.waitForFunction(() => window.__impreso === true, null, { timeout: 3000 }).catch(() => {});
  ok(await p.evaluate(() => window.__impreso === true), "Se abre el diálogo de impresión");
  const codigo = (await p.locator(".aviso.ok strong").nth(1).innerText()).trim();
  if (CAPTURAS) {
    await p.emulateMedia({ media: "print" });
    await p.screenshot({ path: path.join(CAPTURAS, "paz_y_salvo.png"), fullPage: true });
    await p.emulateMedia({ media: "screen" });
  }

  console.log("Aprobación de la renovación");
  await entrar(p, "rafael");
  await p.click(`tr[data-abrir]:has-text("${numeroRenovacion}")`);
  ok((await p.locator(".req", { hasText: "Paz y salvo de la empresa" }).locator(".chip").innerText()).includes("1041"), "Requisito de paz y salvo se cumple solo");
  await p.click("[data-accion=enviar-revision]");
  await p.click("[data-accion=devolver]");
  await confirmarPin(p, "0000", "Falta firma en la solicitud");
  await esperarTexto(p, "main .aviso", "Falta firma");
  ok((await p.locator("main .aviso").first().innerText()).includes("Falta firma"), "Devolver deja el motivo visible");
  await p.click("[data-accion=enviar-revision]");
  await p.click("[data-accion=aprobar]");
  await confirmarPin(p);
  await p.click("[data-accion=ante-autoridad]");
  await p.fill("#dialogoForm input[name=numero]", "TV-2026-555");
  await p.fill("#dialogoForm input[name=fecha]", fecha(0));
  await p.click("#dialogoForm button[value=ok]");
  await esperarTexto(p, ".paso.actual", "Radicado ante autoridad");
  ok((await p.locator(".paso.actual").innerText()) === "Radicado ante autoridad", "Renovación radicada ante Tránsito");

  console.log("Salida con recibo de pago");
  await p.click("[data-accion=dar-salida]");
  await p.fill("#dialogoForm input[name=recibo]", "RC-0457");
  await p.fill("#dialogoForm input[name=valor]", "185000");
  await p.selectOption("#dialogoForm select[name=formaPago]", "Transferencia");
  await p.click("#dialogoForm button[value=ok]");
  await esperarTexto(p, "h2:has-text('Trazabilidad') + .tarjeta", "RC-0457");
  const traza = await p.locator("h2:has-text('Trazabilidad') + .tarjeta").innerText();
  ok(traza.includes("RC-0457") && traza.includes("185.000") && traza.includes("Transferencia"), "Salida registra recibo, valor y forma de pago");
  ok(/atendió/i.test(traza) && /firmó y autorizó/i.test(traza) && traza.includes("Rafael Martínez"), "Trazabilidad muestra quién atendió y quién firmó");
  ok(await p.locator("[data-accion=dar-salida]").count() === 0, "No se puede dar salida dos veces");

  console.log("Envío por correo (webhook n8n simulado)");
  let enviado = null, claveRecibida = null;
  await p.route("https://n8n.prueba.local/**", async r => {
    claveRecibida = r.request().headers()["x-rdi-clave"];
    enviado = JSON.parse(r.request().postData()); await r.fulfill({ status: 200, body: "{}" });
  });
  await p.click("nav [data-vista=ajustes]");
  await p.fill("#formCorreo input[name=webhook]", "https://n8n.prueba.local/webhook/enviar-documento");
  await p.click("#formCorreo button");
  ok(await p.locator(".toast", { hasText: "Falta la clave" }).count() === 1, "Exige la clave del webhook");
  await p.fill("#formCorreo input[name=clave]", "clave-prueba-123");
  await p.click("#formCorreo button");
  await p.click("nav [data-vista=lista]");
  await p.click(`tr[data-abrir]:has-text("${numeroRenovacion}")`);
  await p.click("[data-accion=enviar-correo]");
  await p.fill("#dialogoForm input[name=para]", "propietario@correo.com");
  await p.click("#dialogoForm button[value=ok]");
  await p.waitForFunction(() => document.body.innerText.includes("Correo enviado"), null, { timeout: 30000 });
  ok(enviado && enviado.para === "propietario@correo.com" && enviado.archivo.base64.length > 1000, "El webhook recibe el PDF adjunto");
  ok(claveRecibida === "clave-prueba-123", "El webhook recibe la clave en la cabecera X-RDI-Clave");
  ok(enviado && Buffer.from(enviado.archivo.base64, "base64").slice(0, 4).toString() === "%PDF", "El adjunto es un PDF válido");
  ok((await p.locator("h2:has-text('Trazabilidad') + .tarjeta").innerText()).includes("propietario@correo.com"), "El envío queda en la trazabilidad");
  if (enviado && CAPTURAS) fs.writeFileSync(path.join(CAPTURAS, enviado.archivo.nombre), Buffer.from(enviado.archivo.base64, "base64"));
  await p.click("[data-accion=imprimir]");
  ok((await p.locator("#impresion").innerText()).includes("RC-0457"), "La constancia impresa incluye la trazabilidad");

  console.log("Verificación y bitácora");
  await p.click("nav [data-vista=ajustes]");
  await p.fill("#formVerificar input", codigo.toLowerCase());
  await p.click("#formVerificar button");
  ok((await p.locator("#resultadoVerificar").innerText()).includes("auténtico"), "Código de verificación válido");
  await p.fill("#formVerificar input", "FALSO12345");
  await p.click("#formVerificar button");
  ok((await p.locator("#resultadoVerificar").innerText()).includes("No existe"), "Código falso se detecta");
  await p.click("nav [data-vista=bitacora]");
  const filas = await p.locator("tbody tr").count();
  ok(filas > 20, `Bitácora registra todo (${filas} entradas)`);

  console.log("Cambio de PIN");
  await p.click("nav [data-vista=ajustes]");
  await p.fill("#formPin input[name=actual]", "0000");
  await p.fill("#formPin input[name=nuevo]", "4821");
  await p.click("#formPin button");
  await entrar(p, "rafael", "0000");
  ok(await p.locator("#loginError").isVisible(), "El PIN anterior ya no sirve");
  await entrar(p, "rafael", "4821");
  ok(await p.locator("#usuarioNombre").isVisible(), "Entra con el PIN nuevo");

  console.log("Persistencia y celular");
  await p.reload();
  ok(await p.locator("tr[data-abrir]").count() === 2, "Los trámites siguen tras recargar");
  if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, "lista_escritorio.png") });
  await p.click(`tr[data-abrir]:has-text("${numeroRenovacion}")`);
  if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, "detalle_escritorio.png"), fullPage: true });
  await p.setViewportSize({ width: 390, height: 844 });
  const anchoDoc = await p.evaluate(() => document.documentElement.scrollWidth);
  ok(anchoDoc <= 390, `Sin desplazamiento horizontal en celular (${anchoDoc}px)`);
  if (CAPTURAS) await p.screenshot({ path: path.join(CAPTURAS, "detalle_celular.png"), fullPage: true });

  ok(errores.length === 0, "Sin errores de JavaScript" + (errores.length ? ": " + errores.join(" | ") : ""));
  await navegador.close();
  console.log(`\n${total - fallas}/${total} pruebas aprobadas`);
  process.exit(fallas ? 1 : 0);
})();
