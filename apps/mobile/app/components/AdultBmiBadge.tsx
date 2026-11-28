import type { StyleProp, ViewStyle } from "react-native"
import { classifyAdultBmi, type ClassifyAdultBmiInput } from "@hikmahealth/common"

import { Text } from "@/components/Text"
import { View } from "@/components/View"

type Props = ClassifyAdultBmiInput & {
  style?: StyleProp<ViewStyle>
}

/**
 * Spanish WHO label for an adult BMI. Renders nothing for a child, an unknown
 * age, or a vital missing height or weight — the number is shown by the caller.
 */
export function AdultBmiBadge({
  style,
  bmi,
  heightCm,
  weightKg,
  ageYears,
  dateOfBirth,
  asOf,
}: Props) {
  const classification = classifyAdultBmi({
    bmi,
    heightCm,
    weightKg,
    ageYears,
    dateOfBirth,
    asOf,
  })
  if (!classification) return null

  return (
    <View
      testID="bmi-category"
      accessibilityLabel={classification.label}
      style={[
        $badge,
        { backgroundColor: classification.backgroundColor, borderColor: classification.color },
        style,
      ]}
    >
      <Text
        text={classification.label}
        size="xs"
        preset="bold"
        style={{ color: classification.color }}
      />
    </View>
  )
}

const $badge: ViewStyle = {
  paddingHorizontal: 8,
  paddingVertical: 2,
  borderRadius: 4,
  borderWidth: 1,
}
