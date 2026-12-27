// "English / العربية" shown as two lines so bidi text never mixes
export default function Bi({ text }) {
  const i = text.indexOf(' / '), ar = text.slice(i + 3)
  if (i < 0 || !/[\u0600-\u06FF]/.test(ar)) return <span className="block" dir="auto">{text}</span>
  return <><span className="block" dir="ltr">{text.slice(0, i)}</span><span className="block" dir="rtl" lang="ar">{ar}</span></>
}
