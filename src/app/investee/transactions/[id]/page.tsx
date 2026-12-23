import { TransactionPage, type TransactionPageProps } from "@/components/transaction/transaction-page";

export default function Page(props: TransactionPageProps) {
  return <TransactionPage {...props} role="investee" />;
}
