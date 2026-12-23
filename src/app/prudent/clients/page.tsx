import type { Metadata } from "next";
import { saveOrganisation } from "@/app/prudent/actions";
import { Empty, PageHeader, Section } from "@/components/bits";
import { Field, FormDialog, Select } from "@/components/form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth";
import { listOrganisations } from "@/lib/data";
import type { Organisation } from "@/lib/types";

export const metadata: Metadata = { title: "Clients" };

function Fields({ o }: { o?: Organisation }) {
  return (
    <>
      {o ? <input type="hidden" name="kind" value={o.kind} /> : <Select label="Type" name="kind" defaultValue="investee" options={[["investee", "Investee"], ["investor", "Investor"]]} />}
      <Field label="Business name" name="name" required defaultValue={o?.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Sector" name="sector" defaultValue={o?.sector ?? ""} /><Field label="Registration number" name="registration_no" defaultValue={o?.registration_no ?? ""} />
        <Field label="Contact name" name="contact_name" defaultValue={o?.contact_name ?? ""} /><Field label="Contact email" name="contact_email" type="email" defaultValue={o?.contact_email ?? ""} />
      </div>
      <Field label="Address" name="address" defaultValue={o?.address ?? ""} />
    </>
  );
}

export default async function Clients() {
  await requireRole("prudent");
  const orgs = await listOrganisations();
  return (
    <>
      <PageHeader title="Clients" sub="Investee and investor profiles, kept by Prudent.">
        <FormDialog trigger="New client" variant="default" title="New client" submit="Create profile" action={saveOrganisation.bind(null, null)}><Fields /></FormDialog>
      </PageHeader>
      <div className="grid gap-6">
        {(["investee", "investor"] as const).map((kind) => {
          const list = orgs.filter((o) => o.kind === kind);
          return (
            <Section key={kind} title={kind === "investee" ? "Investees" : "Investors"}>
              {list.length ? (
                <Table>
                  <TableHeader><TableRow><TableHead>Business</TableHead><TableHead>Sector</TableHead><TableHead>Registration</TableHead><TableHead>Contact</TableHead><TableHead><span className="sr-only">Edit</span></TableHead></TableRow></TableHeader>
                  <TableBody>{list.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium">{o.name}</TableCell><TableCell>{o.sector}</TableCell><TableCell>{o.registration_no}</TableCell>
                      <TableCell>{o.contact_name}<span className="block text-xs text-muted-foreground">{o.contact_email}</span></TableCell>
                      <TableCell className="text-right"><FormDialog trigger="Edit" title={`Edit ${o.name}`} submit="Save changes" action={saveOrganisation.bind(null, o.id)}><Fields o={o} /></FormDialog></TableCell>
                    </TableRow>
                  ))}</TableBody>
                </Table>
              ) : <Empty>None yet.</Empty>}
            </Section>
          );
        })}
      </div>
    </>
  );
}
