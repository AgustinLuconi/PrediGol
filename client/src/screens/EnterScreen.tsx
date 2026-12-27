import { useState } from "react";
import { getMe } from "../api/groups";
import ErrorBanner from "../components/ErrorBanner";
import { primaryButton } from "../components/Field";
import ScreenTitle from "../components/ScreenTitle";
import { TeamsSkeleton } from "../components/Skeletons";
import { setToken, useToken } from "../hooks/storage";
import { useResource } from "../hooks/useResource";
import { navigate } from "../hooks/useRoute";

/** Llega desde el enlace personal. Se confirma antes, para no pisar a quien ya juega en este dispositivo. */
export default function EnterScreen({ token }: { token: string }) {
  const current = useToken();
  const [replacing] = useState(current !== "" && current !== token);
  const { data, error, reload } = useResource(`entrar:${token}`, () => getMe(token));

  if (error?.status === 401) {
    return (
      <ScreenTitle detail="Revisá que esté completo, tal como lo copiaste. Si lo perdiste, pedile a tu grupo la invitación y entrá con otro nombre.">
        Ese enlace personal no funciona
      </ScreenTitle>
    );
  }
  if (error) return <ErrorBanner message={error.message} onRetry={reload} />;
  if (!data) return <TeamsSkeleton />;

  const enter = () => {
    setToken(token);
    // Reemplaza la dirección para que el enlace no quede a la vista.
    navigate({ screen: "grupos" }, { replace: true });
  };
  return (
    <>
      <ScreenTitle
        detail={
          replacing
            ? "En este dispositivo ya hay otra persona jugando. Si entrás, vas a dejar de ver sus grupos acá; para volver hace falta su enlace personal."
            : "Este dispositivo va a quedar asociado a tu nombre en el Prode con amigos."
        }
      >
        Hola, {data.player.name}
      </ScreenTitle>
      <button onClick={enter} className={primaryButton}>
        Entrar como {data.player.name}
      </button>
    </>
  );
}
