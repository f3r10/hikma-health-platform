"use client";

import { ChevronRight, LucideLogOut, type LucideIcon } from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { Link, useLocation } from "@tanstack/react-router";
import { useAppTranslation } from "@/i18n/use-app-translation";

export function NavMain({
  items,
  handleSignOut,
}: {
  items: {
    titleKey: string;
    url: string;
    icon?: LucideIcon;
    isActive?: boolean;
    items?: {
      titleKey: string;
      url: string;
      icon?: LucideIcon;
    }[];
  }[];
  handleSignOut: () => void;
}) {
  const { t } = useAppTranslation();
  const { pathname } = useLocation();

  const normalize = (p: string) => (p.endsWith("/") ? p.slice(0, -1) : p);
  const isActiveUrl = (url: string) => normalize(pathname) === normalize(url);

  return (
    <SidebarGroup>
      {/* <SidebarGroupLabel>Platform</SidebarGroupLabel> */}
      <SidebarMenu>
        {items.map((item) => (
          <Collapsible
            key={item.titleKey}
            asChild
            defaultOpen={item.isActive}
            className="group/collapsible"
          >
            <SidebarMenuItem>
              {item.items && item.items.length > 0 ? (
                <>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton tooltip={t(item.titleKey)}>
                      {item.icon && <item.icon />}
                      <span>{t(item.titleKey)}</span>
                      <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.items.map((subItem) => (
                        <SidebarMenuSubItem key={subItem.titleKey}>
                          <SidebarMenuSubButton asChild isActive={isActiveUrl(subItem.url)}>
                            <Link to={subItem.url}>
                              <span>{t(subItem.titleKey)}</span>
                            </Link>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </>
              ) : (
                <SidebarMenuButton asChild tooltip={t(item.titleKey)} isActive={isActiveUrl(item.url)}>
                  <Link to={item.url}>
                    {item.icon && <item.icon />}
                    <span>{t(item.titleKey)}</span>
                  </Link>
                </SidebarMenuButton>
              )}
            </SidebarMenuItem>
          </Collapsible>
        ))}
        <SidebarMenuButton
          asChild
          tooltip={t("nav.signOut")}
          data-testid="sign-out-button"
          onClick={handleSignOut}
        >
          <div className="flex space-x-2">
            <LucideLogOut className="w-4 h-4" />
            <span>{t("nav.signOut")}</span>
          </div>
        </SidebarMenuButton>
      </SidebarMenu>
    </SidebarGroup>
  );
}
