import { FC, useState } from "react"
import { ViewStyle } from "react-native"
import DropDownPicker from "react-native-dropdown-picker"

import { Text } from "@/components/Text"
import { View } from "@/components/View"
import {
  listCantons,
  listParishes,
  listProvinces,
  parsePlace,
  serializePlace,
} from "@hikmahealth/ecuador"
import { colors } from "@/theme/colors"
import { useSafeAreaInsetsStyle } from "@/utils/useSafeAreaInsetsStyle"

type Level = "province" | "canton" | "parish"

const labels = (language: string): Record<Level, string> =>
  language === "es"
    ? { province: "Provincia", canton: "Cantón", parish: "Parroquia" }
    : { province: "Province", canton: "Canton", parish: "Parish" }

type EcuadorDpaFieldProps = {
  label: string
  required?: boolean
  value: string
  language: string
  testID?: string
  onChange: (next: string) => void
}

/**
 * Cascading provincia / cantón / parroquia. Works offline: the division
 * list is bundled. The value is the JSON string stored on the attribute.
 */
export const EcuadorDpaField: FC<EcuadorDpaFieldProps> = ({
  label,
  required,
  value,
  language,
  testID,
  onChange,
}) => {
  const place = parsePlace(value) ?? { province: "", canton: "", parish: "" }
  const names = labels(language)
  const [open, setOpen] = useState<Level | null>(null)
  const { paddingTop, paddingBottom } = useSafeAreaInsetsStyle(["top", "bottom"])

  const options: Record<Level, { label: string; value: string }[]> = {
    province: listProvinces().map((entry) => ({ label: entry.name, value: entry.code })),
    canton: (place.province ? listCantons(place.province) : []).map((entry) => ({
      label: entry.name,
      value: entry.code,
    })),
    parish: (place.canton ? listParishes(place.canton) : []).map((entry) => ({
      label: entry.name,
      value: entry.code,
    })),
  }

  const choose = (level: Level, code: string) => {
    if (level === "province") {
      onChange(serializePlace({ province: code, canton: "", parish: "" }))
      return
    }
    if (level === "canton") {
      onChange(serializePlace({ province: place.province, canton: code, parish: "" }))
      return
    }
    onChange(serializePlace({ province: place.province, canton: place.canton, parish: code }))
  }

  return (
    <View gap={8}>
      <Text preset="formLabel" text={label} withAsterisk={required} />
      {(["province", "canton", "parish"] as Level[]).map((level) => (
        <DropDownPicker
          key={level}
          open={open === level}
          setOpen={(next) => {
            const isOpen = typeof next === "function" ? next(open === level) : next
            setOpen(isOpen ? level : null)
          }}
          testID={testID ? `${testID}__${level}` : undefined}
          placeholder={names[level]}
          modalTitle={names[level]}
          style={$dropDown}
          listMode="MODAL"
          modalContentContainerStyle={[$modal, { paddingTop, marginBottom: paddingBottom }]}
          disabled={level !== "province" && options[level].length === 0}
          items={options[level]}
          value={place[level] || null}
          setValue={(callback) => {
            const code = callback(place[level] || null)
            if (typeof code === "string" && code.length > 0) choose(level, code)
          }}
          zIndex={2000}
          zIndexInverse={1000}
        />
      ))}
    </View>
  )
}

const $dropDown: ViewStyle = {
  marginTop: 2,
  borderWidth: 1,
  borderRadius: 4,
  backgroundColor: colors.palette.neutral200,
  borderColor: colors.palette.neutral400,
}

const $modal: ViewStyle = {
  marginTop: 4,
  borderWidth: 1,
  borderRadius: 4,
  backgroundColor: colors.palette.neutral200,
  borderColor: colors.palette.neutral400,
  flex: 1,
}
