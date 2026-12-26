import * as React from "react";
import {
  LayoutDashboard,
  Activity,
  Users,
  UserPlus,
  Building2,
  Calendar,
  Pill,
  BarChart3,
  LogOut,
  FolderCog,
  LucideFormInput,
  LucideListChecks,
  Box,
  LucideSchool2,
  ClipboardEditIcon,
  HatGlassesIcon,
} from "lucide-react";

import { NavMain } from "@/components/nav-main";
import { NavProjects } from "@/components/nav-projects";
import { NavUser } from "@/components/nav-user";
import { TeamSwitcher } from "@/components/team-switcher";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import type User from "@/models/user";
import type Clinic from "@/models/clinic";
import { LanguageSwitcher } from "@/i18n/language-switcher";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { isAdminWebRole } from "@/lib/auth/web-access";

// This is sample data.
export const navData = {
  user: {
    name: "shadcn",
    email: "m@example.com",
    avatar: "/avatars/shadcn.jpg",
  },
  // replace with clinics ?
  teams: [
    {
      name: "Hikma Health",
      // logo: GalleryVerticalEnd,
      logo: () => <img src="/logo187.png" alt="Hikma Health" />,
      plan: "Primary Clinic", // Replace with "Top level" or something like that
    },
    // {
    //   name: "Hikma Health South America Location",
    //   logo: AudioWaveform,
    //   plan: "Startup",
    // },
    // {
    //   name: "Hikma Health Africa Location",
    //   logo: Command,
    //   plan: "Free",
    // },
  ],
  navMain: [
    {
      titleKey: "nav.dashboard",
      url: "/app",
      icon: LayoutDashboard,
      isActive: true,
      items: [],
    },
    {
      titleKey: "nav.stationHub",
      url: "/app/station",
      icon: Activity,
      isActive: true,
      items: [
        {
          titleKey: "nav.stationHub",
          url: "/app/station",
        },
        {
          titleKey: "nav.stationTriage",
          url: "/app/station/triage",
        },
      ],
    },
    {
      titleKey: "nav.patients",
      url: "#",
      icon: Users,
      isActive: true,
      items: [
        {
          titleKey: "nav.patientsList",
          url: "/app/patients",
        },
        {
          titleKey: "nav.registerPatient",
          url: "/app/patients/register",
        },
        {
          titleKey: "nav.customizeRegistration",
          url: "/app/patients/customize-registration-form",
        },
      ],
    },
    {
      titleKey: "nav.eventForms",
      url: "#",
      icon: LucideListChecks,
      isActive: true,
      items: [
        {
          titleKey: "nav.formsList",
          url: "/app/event-forms",
        },
        {
          titleKey: "nav.registerNewForm",
          url: "/app/event-forms/edit",
        },
      ],
    },
    {
      titleKey: "nav.users",
      url: "#",
      icon: UserPlus,
      isActive: true,
      items: [
        {
          titleKey: "nav.usersList",
          url: "/app/users",
        },
        {
          titleKey: "nav.newUser",
          url: "/app/users/edit",
        },
      ],
    },
    {
      titleKey: "nav.clinics",
      url: "#",
      icon: Building2,
      isActive: true,
      items: [
        {
          titleKey: "nav.clinicsList",
          url: "/app/clinics",
        },
        {
          titleKey: "nav.newClinic",
          url: "/app/clinics/edit",
        },
      ],
    },
    {
      titleKey: "nav.appointments",
      url: "#",
      icon: Calendar,
      isActive: true,
      items: [
        {
          titleKey: "nav.appointmentsList",
          url: "/app/appointments",
        },
        {
          titleKey: "nav.newAppointment",
          url: "/app/appointments/edit",
        },
      ],
    },
    {
      titleKey: "nav.inventory",
      url: "#",
      icon: Box,
      isActive: true,
      items: [
        {
          titleKey: "nav.drugCatalogue",
          url: "/app/inventory/drug-catalogue",
        },
        {
          titleKey: "nav.clinicInventory",
          url: "/app/inventory/clinic-inventory",
        },
      ],
    },
    {
      titleKey: "nav.prescriptions",
      url: "#",
      icon: Pill,
      isActive: true,
      items: [
        {
          titleKey: "nav.prescriptionsList",
          url: "/app/prescriptions",
        },
        {
          titleKey: "nav.newPrescription",
          url: "/app/prescriptions/edit",
        },
      ],
    },
    {
      titleKey: "nav.education",
      url: "#",
      icon: LucideSchool2,
      isActive: true,
      items: [
        {
          titleKey: "nav.contentList",
          url: "/app/education",
          icon: BarChart3,
        },
        {
          titleKey: "nav.newContent",
          url: "/app/education/new/editor",
        },
      ],
    },
    {
      titleKey: "nav.dataAnalysis",
      url: "#",
      icon: BarChart3,
      isActive: true,
      items: [
        {
          titleKey: "nav.reports",
          url: "/app/reports",
          icon: BarChart3,
        },
        {
          titleKey: "nav.exploreEvents",
          url: "/app/data/events",
        },
      ],
    },
    {
      titleKey: "nav.settings",
      url: "#",
      icon: FolderCog,
      isActive: true,
      items: [
        {
          // Also carries the QR that points a mobile app at this server.
          titleKey: "nav.devices",
          url: "/app/settings/devices",
        },
        {
          // Client-app layout editors live under this page rather than as their
          // own sidebar entries.
          titleKey: "nav.configuration",
          url: "/app/settings/configurations",
        },
        // {
        //   title: "File Storage",
        //   url: "/app/settings/file-storage",
        // },
      ],
    },
    {
      titleKey: "nav.audit",
      url: "#",
      icon: HatGlassesIcon,
      isActive: true,
      items: [
        {
          titleKey: "nav.syncAttempts",
          url: "/app/audit/sync-attempts",
        },
      ],
    },

    // {
    //   title: "Patient Entries",
    //   url: "/app/entries",
    //   icon: ClipboardEditIcon,
    // },
  ],
  projects: [
    // {
    //   name: "Initiative A for funder X",
    //   url: "#",
    //   icon: Frame,
    // },
  ],
};

type AppSidebarProps = {
  clinics: Clinic.EncodedT[];
  currentUser: User.EncodedT | null;
  handleSignOut: () => void;
} & React.ComponentProps<typeof Sidebar>;

const organizationLevelClinic = {
  id: "organization",
  name: "Hikma Health",
  // logo: GalleryVerticalEnd,
  logo: () => <img src="/logo187.png" alt="Hikma Health" />,
  plan: "Entire Organization", // Replace with "Top level" or something like that
};

const PROVIDER_NAV_TITLE_KEYS = new Set([
  "nav.stationHub",
  "nav.patients",
  "nav.prescriptions",
]);

const PROVIDER_HIDDEN_SUBITEM_KEYS = new Set(["nav.customizeRegistration"]);

function navItemsForRole(role: string | undefined) {
  if (isAdminWebRole(role)) return navData.navMain;
  return navData.navMain
    .filter((item) => PROVIDER_NAV_TITLE_KEYS.has(item.titleKey))
    .map((item) => ({
      ...item,
      items: item.items.filter(
        (subItem) => !PROVIDER_HIDDEN_SUBITEM_KEYS.has(subItem.titleKey),
      ),
    }));
}

export function AppSidebar({
  clinics,
  currentUser,
  handleSignOut,
  ...props
}: AppSidebarProps) {
  const { t } = useAppTranslation();
  const items = navItemsForRole(currentUser?.role);
  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader>
        <TeamSwitcher
          teams={[
            {
              ...organizationLevelClinic,
              plan: t("nav.entireOrganization"),
            },
            ...clinics.map((clinic) => ({
              id: clinic.id,
              name: clinic.name || "",
              logo: () => <img src="/logo187.png" alt={t("common.appName")} />,
              // url: `/app/clinics/${clinic.id}`,
              plan: "",
            })),
          ]}
          onChangeActiveTeam={(id) => {
            if (id === organizationLevelClinic.id) {
              // Handle organization-level actions
            } else {
              // Handle clinic-level actions
            }
          }}
        />
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={items} handleSignOut={handleSignOut} />
        {/* <NavProjects projects={navData.projects} /> */}
      </SidebarContent>
      <SidebarFooter>
        <div className="px-2 pb-2 group-data-[collapsible=icon]:hidden">
          <LanguageSwitcher className="w-full justify-center" />
        </div>
        {currentUser && <NavUser user={currentUser} />}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
