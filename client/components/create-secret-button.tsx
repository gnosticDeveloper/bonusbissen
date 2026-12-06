"use client";

import { Plus } from "lucide-react";
import { useModal } from "./modal";
import { Button } from "./ui/button";
import CreateSecretModal from "./modals/integrations/create-secret-modal";

export default function CreateSecretButton() {
  const { open } = useModal();

  return (
    <Button
      // disabled={disabled}
      onClick={() =>
        open(<CreateSecretModal />, {
          title: "Crear nueva clave secreta",
          description:
            "Ingresa los valores para crear una nueva clave. Una vez creada, se mostrará solo una vez. Aseguráte de copiarla y guardarla en un lugar seguro.",
        })
      }
    >
      <Plus data-icon="inline-start" />
      Crear nueva clave secreta
    </Button>
  );
}
