import type { Route } from "next";
import Link from "next/link";
import { Fragment } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export type Crumb = { title: string; href?: Route };

/** The last crumb is the current page. */
export function PageBreadcrumbs({ crumbs }: { crumbs: readonly Crumb[] }) {
  return (
    <Breadcrumb>
      <BreadcrumbList className="flex-nowrap">
        {crumbs.map(({ title, href }, index) => {
          const isCurrent = index === crumbs.length - 1;
          return (
            <Fragment key={title}>
              {/* A phone has room for the current page only. */}
              <BreadcrumbItem className={isCurrent ? "min-w-0" : "max-lg:hidden"}>
                {isCurrent ? (
                  <BreadcrumbPage className="line-clamp-1 font-medium">{title}</BreadcrumbPage>
                ) : href ? (
                  <BreadcrumbLink asChild>
                    <Link href={href}>{title}</Link>
                  </BreadcrumbLink>
                ) : (
                  title
                )}
              </BreadcrumbItem>
              {!isCurrent && <BreadcrumbSeparator className="max-lg:hidden" />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
