import { navigate } from "../hooks/useRoute";
import Segmented from "./Segmented";

const TABS: { value: "solo" | "amigos"; label: string }[] = [
  { value: "solo", label: "Solo" },
  { value: "amigos", label: "Con amigos" },
];

export default function ProdeTabs({ value }: { value: "solo" | "amigos" }) {
  return (
    <div className="mb-5">
      <Segmented
        label="Modo de juego"
        options={TABS}
        value={value}
        onChange={(next) => navigate(next === "solo" ? { screen: "prode" } : { screen: "grupos" })}
      />
    </div>
  );
}
