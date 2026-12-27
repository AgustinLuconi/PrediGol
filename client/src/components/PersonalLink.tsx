import { useToken } from "../hooks/storage";
import { href } from "../hooks/useRoute";
import { CopyButton } from "./Field";

const origin = () => window.location.origin + window.location.pathname;
export const inviteLink = (code: string) => origin() + href({ screen: "grupo", code });

export default function PersonalLink({ name }: { name: string }) {
  const token = useToken();
  return (
    <section aria-label="Tu enlace personal" className="rounded-lg bg-panel p-4 sm:p-6">
      <h3 className="text-lg font-bold">Tu enlace personal, {name}</h3>
      <p className="mt-1.5 max-w-prose text-suave">
        Sirve para entrar desde otro dispositivo. Guardalo, por ejemplo mandándotelo por WhatsApp: si lo perdés no se
        puede recuperar. No lo compartas, porque quien lo tenga puede jugar por vos.
      </p>
      <div className="mt-4">
        <CopyButton text={origin() + href({ screen: "entrar", token })} label="Copiar mi enlace" />
      </div>
    </section>
  );
}
