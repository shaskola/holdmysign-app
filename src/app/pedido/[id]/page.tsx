import { Tracker } from "@/components/pedido/tracker";

export default async function TrackPage({ params }: PageProps<"/pedido/[id]">) {
  const { id } = await params;
  return <Tracker orderId={id} />;
}
