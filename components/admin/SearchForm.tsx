import { inputClass } from "@/components/front-desk/styles";
import { Button } from "@/components/ui/button";

// Plain GET form, so search works before the page hydrates and the URL can be shared.
export function SearchForm({
  action,
  query,
  label,
  placeholder,
  searchLabel,
  clearLabel,
}: {
  action: string;
  query: string;
  label: string;
  placeholder: string;
  searchLabel: string;
  clearLabel: string;
}) {
  return (
    <form role="search" method="get" action={action} className="flex flex-wrap items-center gap-2">
      <label htmlFor="admin-search" className="sr-only">
        {label}
      </label>
      <input
        id="admin-search"
        name="q"
        type="search"
        defaultValue={query}
        placeholder={placeholder}
        className={`${inputClass} w-56 text-sm`}
      />
      <Button type="submit" variant="outline">
        {searchLabel}
      </Button>
      {query && (
        <a href={action} className="text-sm">
          {clearLabel}
        </a>
      )}
    </form>
  );
}
