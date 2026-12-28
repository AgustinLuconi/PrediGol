import { getPushKey, removePush, savePush } from "../api/groups";

/** "instalar": iPhone y iPad solo permiten avisos desde la pantalla de inicio. */
export type PushState = "activos" | "apagados" | "bloqueados" | "instalar" | "imposible";

const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isInstalled = () => window.matchMedia("(display-mode: standalone)").matches;

const currentSubscription = async () => (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription() ?? null;

export async function pushState(): Promise<PushState> {
  const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return isApple() && !isInstalled() ? "instalar" : "imposible";
  if (Notification.permission === "denied") return "bloqueados";
  const subscription = await currentSubscription();
  if (!subscription || Notification.permission !== "granted") return "apagados";
  // Confirma que el servidor lo tenga a nombre de quien juega ahora en este dispositivo.
  await savePush(subscription.toJSON(), false).catch(() => undefined);
  return "activos";
}

const toBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Hay que llamarla desde un toque: es cuando el navegador deja pedir permiso. */
export async function enablePush(): Promise<{ state: PushState; delivered?: boolean }> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { state: permission === "denied" ? "bloqueados" : "apagados" };
  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  // Una suscripción vieja puede ser de otra clave: se empieza de cero.
  await (await pushManager.getSubscription())?.unsubscribe();
  const subscription = await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes((await getPushKey()).key) });
  try {
    const { delivered } = await savePush(subscription.toJSON(), true);
    return { state: "activos", delivered };
  } catch (err) {
    await subscription.unsubscribe();
    throw err;
  }
}

export async function disablePush(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  // Si no llega al servidor no importa: el próximo envío falla y ahí se borra.
  await removePush(subscription.endpoint).catch(() => undefined);
}
