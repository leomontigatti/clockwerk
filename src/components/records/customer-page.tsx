import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  BuildingIcon,
  IdCardIcon,
  LinkIcon,
  MailIcon,
  MapPinIcon,
  MessagesSquareIcon,
  PhoneIcon,
  PlusIcon,
  ReceiptTextIcon,
  TruckIcon,
} from "lucide-react";

import { QuotesCard } from "#/components/quotes/quote-table.tsx";
import { NewQuoteButton } from "#/components/quotes/quote-wizard.tsx";
import { CustomerDialog } from "#/components/records/customer-form.tsx";
import { LinkConversationDialog } from "#/components/records/link-dialog.tsx";
import { IconButton } from "#/components/records/parts.tsx";
import {
  ActionsMenu,
  CompletenessBadge,
  EditButton,
  Facts,
  IncompleteAlert,
  MissingRecord,
  RecordCard,
  RecordPage,
} from "#/components/records/record-page.tsx";
import { VehicleItems } from "#/components/records/vehicle-items.tsx";
import { VehicleDialog } from "#/components/records/vehicle-dialog.tsx";
import { DropdownMenuItem } from "#/components/ui/dropdown-menu.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { formatPhone } from "#/lib/argentine-phone.ts";
import { customerQuery } from "#/lib/customer-queries.ts";
import { customerLacks, ivaLabels } from "#/lib/customers.ts";
import { contactLabel } from "#/lib/inbox-copy.ts";

export function CustomerPage({ customerId }: { customerId: string }) {
  const { data } = useSuspenseQuery(customerQuery(customerId));
  const editing = useDialog();
  const adding = useDialog();
  const linking = useDialog();
  if (!data) {
    return <MissingRecord title="Clientes">No encontramos este cliente.</MissingRecord>;
  }
  const { customer, vehicles, conversations } = data;
  const lacks = customerLacks(customer);
  return (
    <RecordPage
      title={customer.name}
      parent={{ label: "Clientes", to: "/clientes" }}
      status={lacks.length > 0 && <CompletenessBadge lacks={lacks} />}
      alert={<IncompleteAlert what="Cliente" lacks={lacks} />}
      actions={
        <>
          <ActionsMenu>
            {conversations.map((conversation) => (
              <DropdownMenuItem
                key={conversation.id}
                value={conversation.id}
                render={
                  <Link
                    to="/conversaciones/$conversationId"
                    params={{ conversationId: conversation.id }}
                  />
                }
              >
                <MessagesSquareIcon aria-hidden />
                {conversations.length === 1
                  ? "Ver conversación"
                  : `Ver conversación con ${contactLabel(conversation)}`}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem value="link" onClick={linking.show}>
              <LinkIcon aria-hidden /> Vincular una conversación
            </DropdownMenuItem>
          </ActionsMenu>
          <NewQuoteButton from={{ customerId }} />
        </>
      }
      side={
        <>
          <RecordCard title="Datos" action={<EditButton onClick={editing.show} />}>
            <Facts
              facts={[
                {
                  icon: PhoneIcon,
                  label: "Teléfono",
                  missing: "Sin teléfono",
                  value: customer.phone && formatPhone(customer.phone),
                },
                { icon: MailIcon, label: "Email", missing: "Sin email", value: customer.email },
                {
                  icon: TruckIcon,
                  label: "Domicilio de entrega",
                  missing: "Sin domicilio de entrega",
                  value: customer.deliveryAddress,
                },
                {
                  icon: BuildingIcon,
                  label: "Razón social",
                  missing: "Sin razón social",
                  value: customer.legalName,
                },
                {
                  icon: IdCardIcon,
                  label: "CUIT o DNI",
                  missing: "Sin CUIT o DNI",
                  value: customer.taxId,
                },
                {
                  icon: ReceiptTextIcon,
                  label: "Condición de IVA",
                  missing: "Sin condición de IVA",
                  value: customer.ivaCondition && ivaLabels[customer.ivaCondition],
                },
                {
                  icon: MapPinIcon,
                  label: "Domicilio fiscal",
                  missing: "Sin domicilio fiscal",
                  value: customer.fiscalAddress,
                },
              ]}
            />
          </RecordCard>
          <RecordCard
            title="Vehículos"
            action={<IconButton icon={PlusIcon} label="Nuevo vehículo" onClick={adding.show} />}
          >
            {vehicles.length === 0 ? (
              <p className="text-muted-foreground text-sm">No tiene vehículos.</p>
            ) : (
              <VehicleItems vehicles={vehicles} />
            )}
          </RecordCard>
          <CustomerDialog start={customer} {...editing.shown} />
          <VehicleDialog start={{ customerId }} {...adding.shown} />
          <LinkConversationDialog customerId={customerId} {...linking.shown} />
        </>
      }
    >
      <QuotesCard customerId={customerId} />
    </RecordPage>
  );
}
