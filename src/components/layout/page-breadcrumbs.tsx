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
      <BreadcrumbList>
        {crumbs.map(({ title, href }, index) => {
          const isCurrent = index === crumbs.length - 1;
          return (
            <Fragment key={title}>
              <BreadcrumbItem>
                {isCurrent ? (
                  <BreadcrumbPage>{title}</BreadcrumbPage>
                ) : href ? (
                  <BreadcrumbLink asChild>
                    <Link href={href}>{title}</Link>
                  </BreadcrumbLink>
                ) : (
                  title
                )}
              </BreadcrumbItem>
              {!isCurrent && <BreadcrumbSeparator />}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
