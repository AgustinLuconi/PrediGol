// Recibe los avisos del Prode. No guarda nada sin conexión: la app se carga siempre de la red.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

/** "hoy a las 16:30", con la hora de este celular. */
function when({ date, timeTbd }) {
  const day = new Date(date);
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(day) - midnight(new Date())) / 86400000);
  const name = days === 0 ? "hoy" : days === 1 ? "mañana" : `el ${day.toLocaleDateString("es-AR", { weekday: "long" })}`;
  const time = day.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
  return timeTbd ? name : `${name} a las ${time}`;
}

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Sin contenido legible: se muestra igual, porque el navegador exige un aviso por cada mensaje.
  }
  const options = { icon: "/icon-192.png", lang: "es-AR", tag: "pronosticos", data: { url: "/#grupos" } };
  let title = "Tenés pronósticos pendientes";
  if (message.type === "activado") {
    title = "Avisos activados";
    options.body = "Te vamos a avisar cuando te falte pronosticar algún partido.";
  } else if (message.type === "faltan") {
    title = message.count === 1 ? "Te falta 1 pronóstico" : `Te faltan ${message.count} pronósticos`;
    options.body = `${message.home} - ${message.away} cierra ${when(message)}.`;
    options.data.url = `/#grupo-${encodeURIComponent(message.code)}`;
  }
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const { url } = event.notification.data;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async (windows) => {
      const open = windows[0];
      if (!open) return self.clients.openWindow(url);
      // Si el navegador no deja traerla al frente, igual queda en la pantalla que corresponde.
      await open.focus().catch(() => undefined);
      return open.navigate(url);
    })
  );
});
