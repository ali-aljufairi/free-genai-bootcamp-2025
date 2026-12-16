// The imported あげる patterns lost their block boundaries (#135).
export function formatStructure(text: string) {
  return text
    .replace(/あげる(?=(?:Giver|Recipient|Object)\(\*\))/g, "あげる\n")
    .replace(/ +(?=\(\*\) Giver|\(1\) が$)/g, "\n")
}
