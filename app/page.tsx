import { getTranslations } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";
import { PageContainer } from "@/components/layout/PageContainer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function Home() {
  const t = await getTranslations("home");
  return (
    <PageContainer className="gap-4">
      <h1 className="text-[22px] font-semibold">{t("title")}</h1>
      <p className="text-sm text-muted-foreground">{t("intro")}</p>
      <Banner>
        <strong>{t("bannerTitle")}</strong> {t("bannerBody")}
      </Banner>
      <div className="flex flex-wrap gap-2">
        <Button>{t("primaryAction")}</Button>
        <Button variant="outline">{t("outlineAction")}</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge>{t("statusInService")}</Badge>
        <Badge variant="warning">{t("statusWaiting")}</Badge>
        <Badge variant="danger">{t("statusAbnormal")}</Badge>
        <Badge variant="success">{t("statusDone")}</Badge>
      </div>
      <Table className="min-w-[560px]">
        <TableHeader>
          <TableRow className="border-0">
            <TableHead>{t("colName")}</TableHead>
            <TableHead>{t("colNumber")}</TableHead>
            <TableHead>{t("colBorn")}</TableHead>
            <TableHead>{t("colStatus")}</TableHead>
            <TableHead>
              <span className="sr-only">{t("open")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell className="font-semibold">Mohammed Ahmed</TableCell>
            <TableCell>GN-004512</TableCell>
            <TableCell>M, 12 Mar 1978</TableCell>
            <TableCell>{t("statusInService")}</TableCell>
            <TableCell>
              <Button size="sm">{t("open")}</Button>
            </TableCell>
          </TableRow>
          <TableRow>
            <TableCell className="font-semibold">Fatuma Ahmed</TableCell>
            <TableCell>GN-009871</TableCell>
            <TableCell>F, 2 Aug 1984</TableCell>
            <TableCell>{t("statusWaiting")}</TableCell>
            <TableCell>
              <Button size="sm">{t("open")}</Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </PageContainer>
  );
}
