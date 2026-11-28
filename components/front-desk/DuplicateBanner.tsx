import { getTranslations } from "next-intl/server";
import { Banner } from "@/components/layout/Banner";

export interface BannerItem {
  key: string;
  patientId: string;
  otherId: string;
  name: string;
  otherNumber: string;
  otherName: string;
  escalated: boolean;
}

export async function DuplicateBanner({ items }: { items: BannerItem[] }) {
  const t = await getTranslations("frontDesk.dup");
  return (
    <>
      {items.map((item) => (
        <Banner key={item.key}>
          <a
            href={`/front-desk/duplicates?${new URLSearchParams({ patient: item.patientId, other: item.otherId }).toString()}`}
            className="font-semibold text-warning underline hover:text-warning"
          >
            {t("review")}
          </a>{" "}
          <strong>
            {t("banner", { name: item.name, number: item.otherNumber, otherName: item.otherName })}
          </strong>
          {item.escalated ? ` ${t("escalated")}` : ""}
        </Banner>
      ))}
    </>
  );
}
