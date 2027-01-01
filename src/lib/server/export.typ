// Plantilla de los PDF. Los textos del diario llegan como datos en data.json y nunca se
// interpretan como código de Typst.
#let data = json("data.json")
#let ink = rgb("#2b2536")
#let fur = rgb("#625b70")
#let line-color = rgb("#cbc8d5")
#let crumb = rgb("#dda04e")
#let tail = rgb("#a83a5a")

#set document(title: data.title, author: (), date: none)
#set text(font: ("Libertinus Serif", "Noto Color Emoji", "DejaVu Sans"), size: 11pt, lang: "es", fill: ink)
#set par(leading: 0.7em, spacing: 1em)

// Un texto es una lista de líneas y cada línea, trozos de texto o de emojis.
#let rich(lines) = lines.map(parts => parts.map(part => {
  if type(part) == str { part } else { text(font: "Noto Color Emoji", part.emoji) }
}).join()).join(linebreak())
#let small(body) = text(size: 9pt, fill: fur, body)

#let shape(size, turn) = rotate(turn, polygon(
  fill: crumb,
  ..((9, 5), (18, 3), (29, 8), (35, 18), (31, 30), (19, 36), (8, 32), (3, 21)).map(((x, y)) => (
    x / 38 * size,
    y / 38 * size,
  )),
))

#let mouths = (
  "M8 17.5c1.5-3.3 6.5-3.3 8 0",
  "M8.5 16.5c1.5-1.6 5.5-1.6 7 0",
  "M8.5 15.5h7",
  "M8 14.5c1.5 2 6.5 2 8 0",
  "M7.5 13.5h9c-.5 5-8.5 5-9 0z",
)
#let face(mood) = box(baseline: 20%, image(
  bytes(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#625b70' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='10'/>"
      + if mood == 1 { "<path d='m6.8 8.5 2.7-1.7M17.2 8.500l-2.7-1.7'/>" } else { "" }
      + "<path d='M9 10.5v.01M15 10.5v.01' stroke-width='2.5'/><path d='"
      + mouths.at(mood - 1)
      + "'/></svg>",
  ),
  format: "svg",
  height: 1.1em,
))

#let tag(item) = box[#box(circle(radius: 0.28em, fill: rgb(item.color), stroke: 0.5pt + fur))#h(0.35em)#rich(item.name)]

#let picture(item, height) = {
  let width = height * item.ratio
  box(width: width, {
    let photo = image(item.file, width: width, height: height, fit: "cover")
    if item.video == none { photo } else {
      box({
        photo
        place(center + horizon, circle(radius: 0.55cm, fill: rgb("#17141dbf")))
        place(center + horizon, dx: 0.06cm, polygon(fill: white, (0cm, 0cm), (0.4cm, 0.24cm), (0cm, 0.48cm)))
      })
    }
    if item.video != none { block(above: 0.4em, small(item.video)) }
    if item.place != none { block(above: 0.4em, small(link(item.place.url, item.place.name))) }
  })
}

// Filas que ocupan todo el ancho, como en la web, sin agrandar demasiado una foto suelta.
#let gallery(items) = layout(size => {
  let gap = 0.25cm
  let rows = ()
  let row = ()
  for item in items {
    row.push(item)
    if row.map(i => i.ratio).sum() >= 2.1 {
      rows.push(row)
      row = ()
    }
  }
  if row.len() > 0 { rows.push(row) }
  for row in rows {
    let height = calc.min(8.5cm, (size.width - gap * (row.len() - 1)) / row.map(i => i.ratio).sum())
    block(breakable: false, above: gap, below: gap, stack(dir: ltr, spacing: gap, ..row.map(item => picture(item, height))))
  }
})

#let entry(item) = {
  if item.body.len() > 0 { par(rich(item.body)) }
  if item.photos.len() > 0 { gallery(item.photos) }
  let details = ()
  if item.mood != none { details.push(box[#face(item.mood.level) #item.mood.name]) }
  details += item.tags.map(tag)
  details += item.places.map(place => link(place.url, place.name))
  if details.len() > 0 { block(above: 0.8em, small(details.join(h(1.1em, weak: true)))) }
}

#let chart(mood) = layout(size => {
  let left = 1.9cm
  let width = size.width - left - 0.2cm
  let y(value) = (5 - value) * 0.8cm + 0.2cm
  let spot(point) = (left + point.at(0) * width, y(point.at(1)))
  block(width: size.width, height: 4.2cm, {
    for (i, name) in mood.levels.enumerate() {
      place(dy: y(i + 1), line(start: (left, 0cm), length: width, stroke: 0.5pt + line-color))
      place(dy: y(i + 1) - 0.13cm, small(name))
    }
    for (at, name) in mood.ticks { place(dx: left + at * width - 0.5cm, dy: 3.75cm, box(width: 1cm, align(center, small(name)))) }
    for (a, b) in mood.points.zip(mood.points.slice(1)) {
      place(line(start: spot(a), end: spot(b), stroke: (paint: tail, thickness: 1.2pt, cap: "round")))
    }
    for point in mood.points {
      let (x, y) = spot(point)
      place(dx: x - 0.1cm, dy: y - 0.1cm, circle(radius: 0.1cm, fill: tail))
    }
  })
})

#show heading: set text(hyphenate: false)
#show heading.where(level: 1): it => block(above: 0em, below: 1em, text(size: 21pt, it.body))
#show heading.where(level: 2): it => block(above: 2em, below: 0.9em, sticky: true, {
  text(size: 13pt, it.body)
  v(-0.6em)
  line(length: 100%, stroke: 0.5pt + line-color)
})

// Portada
#page(margin: 2.5cm, {
  place(top + right, dx: 0.3cm, shape(3.4cm, 12deg))
  place(top + right, dx: -4cm, dy: 2.6cm, shape(1.5cm, 80deg))
  place(top + right, dx: -6cm, dy: 4.8cm, shape(0.9cm, 200deg))
  place(top + right, dx: -7.6cm, dy: 6.6cm, shape(0.45cm, 140deg))
  v(1fr)
  set par(leading: 0.45em, justify: false)
  text(size: 13pt, fill: fur)[Rat’s Crumbs]
  v(0.2cm)
  text(size: 28pt, weight: "bold", hyphenate: false, data.title)
  if data.dates != none {
    v(0.1cm)
    text(size: 14pt, data.dates)
  }
  if data.counts != none {
    v(0.6cm)
    text(size: 12pt, data.counts)
  }
  if data.filter.len() > 0 {
    v(0.2cm)
    text(size: 11pt)[Solo notas con: #data.filter.map(tag).join(h(1em, weak: true))]
  }
  v(1fr)
  small[Exportado el #data.exported]
})

#set page(
  margin: (x: 2.2cm, top: 2.2cm, bottom: 2.2cm),
  footer: context { small[#data.title #h(1fr) #counter(page).display()] },
)
#counter(page).update(1)

#if data.months.len() > 2 {
  text(size: 21pt, weight: "bold")[Índice]
  v(0.4cm)
  outline(title: none, depth: 1)
  pagebreak()
}

#if data.summary != none {
  let summary = data.summary
  heading(level: 1, "Resumen")
  if summary.note.len() > 0 { par(rich(summary.note)) }
  block(above: 1.4em, below: 1.4em, grid(
    columns: summary.figures.len() * (1fr,),
    ..summary.figures.map(((name, value)) => {
      text(size: 20pt, weight: "bold", str(value))
      linebreak()
      small(name)
    }),
  ))
  if summary.mood != none {
    heading(level: 2, "Estado de ánimo")
    chart(summary.mood)
  }
  if summary.tags.len() > 0 {
    heading(level: 2, "Etiquetas más usadas")
    let most = summary.tags.first().count
    grid(
      columns: (auto, 1fr, auto),
      column-gutter: 0.5cm,
      row-gutter: 0.3cm,
      align: horizon,
      ..summary
        .tags
        .map(item => (tag(item), rect(width: 100% * item.count / most, height: 0.25cm, fill: crumb), str(item.count)))
        .flatten(),
    )
  }
  if summary.photos.len() > 0 {
    heading(level: 2, "Fotos destacadas")
    gallery(summary.photos)
  }
  if data.months.len() > 0 { pagebreak() }
}

#for (i, month) in data.months.enumerate() {
  if i > 0 { pagebreak(weak: true) }
  heading(level: 1, month.title)
  for day in month.days {
    heading(level: 2, day.title)
    day.entries.map(entry).join(v(0.5cm))
  }
}
