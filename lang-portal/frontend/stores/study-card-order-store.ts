import * as z from "zod"
import { studyOptions } from "@/components/study-session/constants"
import { useStudyPreference } from "./study-preferences"

const schema = z.array(z.string())
const defaultOrder = studyOptions.map((option) => option.type)

export function useStudyCardOrderStore() {
  const [order, setCardOrder] = useStudyPreference("order", schema, defaultOrder)
  const rank = (type: string) => (order.includes(type) ? order.indexOf(type) : order.length)
  const options = [...studyOptions].sort((a, b) => rank(a.type) - rank(b.type))
  return {
    options,
    customized: options.some((option, index) => option.type !== defaultOrder[index]),
    setCardOrder,
    resetOrder: () => setCardOrder(defaultOrder),
  }
}
