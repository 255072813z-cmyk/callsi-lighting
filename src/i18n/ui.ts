// Interface text in every language. English is the reference: zh and ru must have exactly the same keys (the
// Dict type enforces it). Pairs like [plain, bold] render as "plain <b>bold</b>".
// Facts (certifications, warranty, company figures) never live here — they come from src/data via the data layer.

const en = {
  htmlLang: "en", ogLocale: "en_US", numberLocale: "en-US", langName: "English",
  skip: "Skip to content",
  nav: { products: "Products", downloads: "Downloads", about: "About", contact: "Contact", specList: "Spec List", main: "Main",
    language: "Language" },
  homeAria: (brand: string) => `${brand} home`,
  specListAria: (n: number) => `Spec list, ${n} ${n === 1 ? "item" : "items"}`,
  openMenu: "Open menu", closeMenu: "Close menu",

  footer: {
    note: (brand: string, certs: string, warranty: string) =>
      `Specifications and images are taken from the ${brand} catalogue. Certifications: ${certs}. Warranty ${warranty}.`,
    categories: "Product categories", company: "Company", aboutBrand: (b: string) => `About ${b}`, contact: "Contact",
    office: "Office", factory: "Factory", copyright: (y: number, name: string) => `Copyright © ${y} ${name}.`,
  },

  home: {
    title: "LED Architectural & Landscape Lighting",
    hero: "LED architectural & landscape lighting.",
    lead: ["Linear lights, wall washers, floodlights, pixel dots, underwater, inground, tunnel and high bay lights —",
      "designed, developed and manufactured in Guzhen, Zhongshan."],
    browse: "Browse products", buildList: "Build a spec list", highlights: "Highlights.",
    range: "The range", productSeries: "product series",
    modelsIn: (m: number, s: number) => `${m} models in ${s} categories`,
    certified: "Certified", warranty: "Warranty", patented: "Patented design", learnMore: "Learn more",
    factory: "The factory", location: "Guzhen, Zhongshan, Guangdong, China",
    control: "Power supply & control", controlTitle: "Two-wire full-CCT dimming and colour tuning.",
    controlText: "Over the mains power line, with no separate signal cabling — scenes, schedules and 4G remote control from a mobile app.",
    explore: "Explore the range.", allProducts: "All products",
    cta: "Planning a project?", ctaLead: ["Add models to your spec list, print it as an A4 sheet, or", "send it to us for a quotation."],
    startList: "Start a spec list", contactUs: "Contact us",
  },
  series: (n: number) => `${n} series`,

  cct: {
    eyebrow: "Colour temperature", title: "Full-CCT.", range: "1800K to 24000K.",
    tone: { warm: "Warm white", neutral: "Neutral white", cool: "Cool white", blue: "Blue-white" },
    label: "Colour temperature in kelvin", valueText: (k: number, tone: string) => `${k} kelvin, ${tone}`,
    presets: "Catalogue colour temperatures",
    note: "Tick marks show the colour temperatures listed in the catalogue. On-screen colour is an approximation.",
  },

  products: {
    title: "Products", h1: "Products.",
    lead: (brand: string) => [`Every series and model from the ${brand} catalogue —`, "with specifications as printed."],
    desc: (brand: string) => `All ${brand} LED lighting series — linear lights, wall washers, floodlights, pixel dots, underwater, inground, tunnel and high bay lights, with full technical specifications.`,
    categories: "Categories", all: "All products", search: "Search by name or model", searchPh: "Search models, e.g. JLS-XQL",
    type: "Type", allTypes: "All types", ip: "IP rating", allIps: "All IP ratings", voltage: "Voltage",
    allVoltages: "All voltages", control: "Control", allControls: "All controls", clear: "Clear filters",
    none: "No series match these filters.", showAll: "Show all products", patented: "Patented design",
  },

  product: {
    describe: (name: string, models: string, brand: string, bits: string) =>
      `${name} ${models} by ${brand}${bits ? ` — ${bits}` : ""}. Full technical specifications.`,
    kind: { product: "Product", detail: "Detail", "dimension-drawing": "Dimensions" } as Record<string, string>,
    cctChart: "Colour temperatures in the catalogue chart", cctAlt: "colour temperature",
    overview: "Overview", techSpecs: "Tech Specs", compare: "Compare", addToList: "Add to list", local: "Product",
    breadcrumb: "Breadcrumb",
    footnote: (brand: string, certs: string, warranty: string) =>
      `Specifications as printed in the ${brand} catalogue. Certifications: ${certs}. Warranty ${warranty}.`,
    moreIn: (t: string) => `More in ${t}.`, seeAll: "See all",
    pickLead: { power: "Wattage.", dimensions: "Size.", moduleSize: "Size.", cutout: "Size.", beamAngle: "Beam angle." } as Record<string, string>,
    modelLead: "Model.", whichOne: "Which one is right for your project?", powerLead: "Power.", chooseWattage: "Choose the wattage.",
    qtyLead: "Quantity.", howMany: "How many for this project?", selection: "Your selection", qty: (n: number) => `Qty ${n}`,
    added: "Added to Spec List", add: "Add to Spec List", addedAria: (m: string) => `${m} added to your spec list.`,
    review: "Review spec list", ask: "Ask a question", sheet: "Spec sheet (A4)", model: "Model",
    oneOf: (n: number) => `One of ${n} variants.`, compareAll: "Compare all", details: "Details",
    noData: "The catalogue prints no further technical data for this model.", seeOverview: "See the overview",
    askDetails: "Ask us for details", other: "Other",
    compareTitle: (n: number) => [`Compare all ${n} variants`, "."] as [string, string],
    compareTitleOf: (n: number) => [`Compare all ${n} variants of `, "."] as [string, string],
    select: "Select", selected: "Selected", cutout: (v: string) => `cut-out ${v}`,
    wa: (name: string, model: string, power: string, qty: number) =>
      `Hello CALLSI, I'm interested in ${name} — ${model}${power ? ` (${power})` : ""}, quantity ${qty}.`,
    images: "Product images", slide: (j: number, n: number, k: string) => `${j} of ${n}: ${k}`,
    chooseImage: "Choose an image", showImage: (j: number, k: string) => `Show image ${j}: ${k}`,
  },

  specGroups: { Electrical: "Electrical", Light: "Light", Control: "Control", "Size and construction": "Size and construction",
    Environment: "Environment", Notes: "Notes" } as Record<string, string>,
  specLabels: {
    model: "Model", power: "Power", voltage: "Voltage", lightColour: "Light colour / CCT", control: "Control",
    operatingTemp: "Operating temperature", beamAngle: "Beam angle", ledChips: "LED chips", dimensions: "Dimensions",
    moduleSize: "Module size", cutout: "Cut-out", ipRating: "IP rating", material: "Material", notes: "Notes",
    recommendedVoltage: "Recommended operating voltage", powerFactor: "Power factor (typ.)",
    inputVoltageRange: "Input voltage range", inputCurrent: "Input current", efficiency: "Efficiency (typ.)",
    maxInputPower: "Max. input power", defaultCurrent: "Default current", maxCaseTemp: "Max. case temperature",
    thd: "THD (typ.)",
  } as Record<string, string>,
  /** Words inside printed values ("-30 °C to +50 °C", "OD Ø395 mm"). */
  valueWords: [] as [RegExp, string][],

  sheet: {
    title: (m: string) => `Spec sheet ${m}`, desc: (name: string, models: string) => `A4 specification sheet for ${name} ${models}.`,
    back: "← Back to product", print: "Print / save as PDF", dimensions: "dimensions",
    footnote: (brand: string, certs: string, warranty: string) =>
      `Specifications as printed in the ${brand} catalogue. ${certs} · Warranty ${warranty}.`,
  },

  list: {
    title: "Spec list", h1: "Your spec list.", desc: "Your selected products — print, copy or send for a quotation.",
    lead: ["Print it as an A4 sheet, copy it, or", "send it to us for a quotation."],
    heading: (site: string) => `Spec list — ${site}`,
    line: (n: number, model: string, power: string, name: string, qty: number, note: string) =>
      `${n}. ${model}${power ? ` (${power})` : ""} — ${name} — qty ${qty}${note ? ` — ${note}` : ""}`,
    empty: "Your spec list is empty.", emptyText: "Open a product, choose a model and select Add to Spec List.",
    browse: "Browse products", printed: (phone: string, d: string) => `${phone} · printed ${d}`,
    gone: "This product is no longer listed.", noteFor: (m: string) => `Note for ${m}`, thisItem: "this item",
    addNote: "Add a note", note: (n: string) => `Note: ${n}`, qty: (n: number) => `Qty ${n}`, remove: "Remove",
    removeAria: (m: string) => `Remove ${m}`, item: "item", summary: "Summary", products: "Products",
    total: "Total quantity", quote: "Request a quotation", print: "Print A4", copied: "Copied", copy: "Copy as text",
    whatsapp: "Send via WhatsApp", confirmClear: "Remove all items from your spec list?", clear: "Clear spec list",
    local: "Your spec list is saved in this browser only.", quoteTitle: "Request a quotation.",
    quoteText: (n: number, total: string) =>
      `We reply by e-mail. Your spec list — ${n} ${n === 1 ? "product" : "products"}, ${total} pieces — is attached automatically.`,
    send: "Send inquiry",
  },

  form: {
    name: "Name", email: "E-mail", company: "Company", country: "Country or region", phone: "Phone or WhatsApp",
    message: "Message — project, quantities, questions", optional: " (optional)",
    errBoth: "Please enter your name and a valid e-mail address.", errName: "Please enter your name.",
    errEmail: "Please enter a valid e-mail address.", thanks: "Thank you. Your message has been sent.",
    reply: "Our team will reply by e-mail.", sending: "Sending…", send: "Send",
    errNone: "Online forms are not connected yet. Please call or message us instead.",
    errHttp: (s: number) => `The form could not be sent (error ${s}). Please try again or contact us directly.`,
    errNetwork: "The form could not be sent — please check your connection, or contact us directly.",
  },

  gate: {
    forget: "Not you? Forget my details on this device", title: "Unlock all downloads.",
    text: "One short form. This device remembers it for 30 days.", button: "Unlock downloads",
  },

  downloads: {
    title: "Downloads", h1: "Downloads.", desc: (brand: string) => `${brand} product data and A4 spec sheets for every series.`,
    lead: ["An A4 spec sheet for every series — print it or save it as PDF —", "and the full range as a spreadsheet."],
    data: "Product data — all series",
    dataMeta: (s: number, m: number, v: number) => `CSV · ${s} series · ${m} models · ${v} rows · opens in Excel, Numbers and WPS`,
    csv: "Download CSV", sheets: "Spec sheets.", sheetsText: "A4, ready to print or save as PDF.",
    count: (n: number) => `${n} sheets`, view: "View sheet",
  },

  csv: { category: "Category", type: "Type", series: "Series", model: "Model", powerOptions: "Power options", page: "Web page" },

  about: {
    title: "About", eyebrow: (b: string) => `About ${b}`,
    desc: (b: string) => `${b}: founded 2014 in Guzhen, Zhongshan — design, R&D, production, sales and service of LED architectural lighting.`,
    how: "How we work.", certs: "Certifications", warranty: "Warranty", office: "Office", factory: "Factory",
    locations: "Locations", contact: "Contact us", browse: "Browse products",
  },

  contact: {
    title: "Contact", h1: "Contact.", desc: (b: string, phone: string) => `Contact ${b}: phone ${phone}, WeChat, or send us a message.`,
    lead: ["Tell us about your project —", "we reply by e-mail."], send: "Send a message.", sendBtn: "Send message",
    phone: "Phone", whatsapp: "Chat on WhatsApp", wechat: "WeChat", scan: "Scan with WeChat to talk to our team.",
    office: "Office", factory: "Factory", hello: "Hello CALLSI, I'd like to ask about your lighting products.",
  },

  notFound: { title: "This page isn’t here.", text: "The link may be old, or the product may have moved.",
    browse: "Browse products", home: "Home" },

  qty: { label: "Quantity", dec: "Decrease quantity", inc: "Increase quantity" },
};

export type Dict = typeof en;

const zh: Dict = {
  htmlLang: "zh-CN", ogLocale: "zh_CN", numberLocale: "zh-CN", langName: "中文",
  skip: "跳到正文",
  nav: { products: "产品", downloads: "下载", about: "关于我们", contact: "联系我们", specList: "选型清单", main: "主导航",
    language: "语言" },
  homeAria: (brand) => `${brand} 首页`,
  specListAria: (n) => `选型清单，${n} 项`,
  openMenu: "打开菜单", closeMenu: "关闭菜单",

  footer: {
    note: (brand, certs, warranty) => `规格参数和图片均取自 ${brand} 产品画册。认证：${certs}。质保 ${warranty}。`,
    categories: "产品分类", company: "公司", aboutBrand: (b) => `关于 ${b}`, contact: "联系方式",
    office: "公司地址", factory: "工厂地址", copyright: (y, name) => `版权所有 © ${y} ${name}`,
  },

  home: {
    title: "LED 建筑与景观照明",
    hero: "LED 建筑与景观照明。",
    lead: ["线条灯、洗墙灯、投光灯、点光源、水底灯、地埋灯、隧道灯和工矿灯——", "在中山古镇自主设计、研发和生产。"],
    browse: "浏览产品", buildList: "建立选型清单", highlights: "亮点。",
    range: "产品线", productSeries: "个产品系列",
    modelsIn: (m, s) => `${s} 大类，共 ${m} 个型号`,
    certified: "认证", warranty: "质保", patented: "外观专利产品", learnMore: "了解更多",
    factory: "工厂", location: "中国广东省中山市古镇镇",
    control: "电源与控制", controlTitle: "二线全色温调光调色。",
    controlText: "通过电力主线控制，无需另布信号线——支持场景、定时和手机 APP 4G 远程控制。",
    explore: "浏览全部产品线。", allProducts: "全部产品",
    cta: "正在规划项目？", ctaLead: ["把型号加入选型清单，打印成 A4 表格，或", "发给我们获取报价。"],
    startList: "开始选型", contactUs: "联系我们",
  },
  series: (n) => `${n} 个系列`,

  cct: {
    eyebrow: "色温", title: "全色温。", range: "1800K 至 24000K。",
    tone: { warm: "暖白", neutral: "中性白", cool: "冷白", blue: "蓝白" },
    label: "色温（开尔文）", valueText: (k, tone) => `${k} 开尔文，${tone}`,
    presets: "画册色温",
    note: "刻度线标出画册列出的色温。屏幕显示的颜色仅为近似效果。",
  },

  products: {
    title: "产品", h1: "产品。",
    lead: (brand) => [`${brand} 画册中的全部系列和型号——`, "规格参数与画册印刷一致。"],
    desc: (brand) => `${brand} 全部 LED 照明系列——线条灯、洗墙灯、投光灯、点光源、水底灯、地埋灯、隧道灯和工矿灯，附完整技术参数。`,
    categories: "产品分类", all: "全部产品", search: "按名称或型号搜索", searchPh: "搜索型号，例如 JLS-XQL",
    type: "类型", allTypes: "全部类型", ip: "防护等级", allIps: "全部防护等级", voltage: "电压",
    allVoltages: "全部电压", control: "控制方式", allControls: "全部控制方式", clear: "清除筛选",
    none: "没有符合筛选条件的系列。", showAll: "显示全部产品", patented: "外观专利产品",
  },

  product: {
    describe: (name, models, brand, bits) => `${brand} ${name} ${models}${bits ? `——${bits}` : ""}。完整技术参数。`,
    kind: { product: "产品", detail: "细节", "dimension-drawing": "尺寸图" },
    cctChart: "画册色温表中的色温", cctAlt: "色温",
    overview: "概述", techSpecs: "技术参数", compare: "对比", addToList: "加入清单", local: "产品",
    breadcrumb: "面包屑导航",
    footnote: (brand, certs, warranty) => `规格参数与 ${brand} 画册印刷一致。认证：${certs}。质保 ${warranty}。`,
    moreIn: (t) => `${t}中的更多产品。`, seeAll: "查看全部",
    pickLead: { power: "功率。", dimensions: "尺寸。", moduleSize: "尺寸。", cutout: "尺寸。", beamAngle: "发光角度。" },
    modelLead: "型号。", whichOne: "哪一款适合你的项目？", powerLead: "功率。", chooseWattage: "请选择功率。",
    qtyLead: "数量。", howMany: "这个项目需要多少？", selection: "你的选择", qty: (n) => `数量 ${n}`,
    added: "已加入选型清单", add: "加入选型清单", addedAria: (m) => `${m} 已加入你的选型清单。`,
    review: "查看选型清单", ask: "咨询问题", sheet: "规格书（A4）", model: "型号",
    oneOf: (n) => `共 ${n} 个规格之一。`, compareAll: "全部对比", details: "详情",
    noData: "画册没有印刷该型号的更多技术参数。", seeOverview: "查看概述",
    askDetails: "联系我们了解详情", other: "其他",
    compareTitle: (n) => [`对比全部 ${n} 个规格`, "。"],
    compareTitleOf: (n) => ["对比 ", ` 的全部 ${n} 个规格。`],
    select: "选择", selected: "已选择", cutout: (v) => `开孔 ${v}`,
    wa: (name, model, power, qty) => `您好 CALLSI，我想咨询 ${name} — ${model}${power ? `（${power}）` : ""}，数量 ${qty}。`,
    images: "产品图片", slide: (j, n, k) => `第 ${j} 张，共 ${n} 张：${k}`,
    chooseImage: "选择图片", showImage: (j, k) => `显示第 ${j} 张：${k}`,
  },

  specGroups: { Electrical: "电气参数", Light: "光学参数", Control: "控制", "Size and construction": "尺寸与结构",
    Environment: "环境", Notes: "备注" },
  specLabels: {
    model: "型号", power: "功率", voltage: "电压", lightColour: "光色 / 色温", control: "控制方式",
    operatingTemp: "工作温度", beamAngle: "发光角度", ledChips: "芯片品牌", dimensions: "规格尺寸",
    moduleSize: "单个尺寸", cutout: "开孔尺寸", ipRating: "防护等级", material: "材质", notes: "备注",
    recommendedVoltage: "推荐工作电压", powerFactor: "功率因数典型值",
    inputVoltageRange: "输入电压范围", inputCurrent: "输入电流", efficiency: "效率典型值",
    maxInputPower: "最大输入功率", defaultCurrent: "默认电流", maxCaseTemp: "最大外壳温度",
    thd: "总谐波失真典型值",
  },
  valueWords: [[/ to /g, " 至 "], [/\bOD\b/g, "外径"], [/\bID\b/g, "内径"]],

  sheet: {
    title: (m) => `规格书 ${m}`, desc: (name, models) => `${name} ${models} A4 规格书。`,
    back: "← 返回产品", print: "打印 / 存为 PDF", dimensions: "尺寸图",
    footnote: (brand, certs, warranty) => `规格参数与 ${brand} 画册印刷一致。${certs} · 质保 ${warranty}。`,
  },

  list: {
    title: "选型清单", h1: "你的选型清单。", desc: "你选择的产品——可打印、复制或发送询价。",
    lead: ["打印成 A4 表格、复制文本，或", "发给我们获取报价。"],
    heading: (site) => `选型清单 — ${site}`,
    line: (n, model, power, name, qty, note) =>
      `${n}. ${model}${power ? `（${power}）` : ""} — ${name} — 数量 ${qty}${note ? ` — ${note}` : ""}`,
    empty: "你的选型清单是空的。", emptyText: "打开一个产品，选择型号，然后点击“加入选型清单”。",
    browse: "浏览产品", printed: (phone, d) => `${phone} · 打印于 ${d}`,
    gone: "该产品已下架。", noteFor: (m) => `${m} 的备注`, thisItem: "此项",
    addNote: "添加备注", note: (n) => `备注：${n}`, qty: (n) => `数量 ${n}`, remove: "移除",
    removeAria: (m) => `移除 ${m}`, item: "此项", summary: "汇总", products: "产品数",
    total: "总数量", quote: "获取报价", print: "打印 A4", copied: "已复制", copy: "复制为文本",
    whatsapp: "通过 WhatsApp 发送", confirmClear: "要清空选型清单中的全部产品吗？", clear: "清空选型清单",
    local: "选型清单只保存在当前浏览器中。", quoteTitle: "获取报价。",
    quoteText: (n, total) => `我们会通过电子邮件回复。你的选型清单（${n} 个产品，共 ${total} 件）会自动附上。`,
    send: "发送询价",
  },

  form: {
    name: "姓名", email: "电子邮箱", company: "公司", country: "国家或地区", phone: "电话或 WhatsApp",
    message: "留言——项目、数量、问题", optional: "（选填）",
    errBoth: "请填写姓名和有效的电子邮箱。", errName: "请填写姓名。",
    errEmail: "请填写有效的电子邮箱。", thanks: "谢谢，你的留言已发送。",
    reply: "我们会通过电子邮件回复你。", sending: "正在发送…", send: "发送",
    errNone: "在线表单暂未开通，请直接致电或通过微信联系我们。",
    errHttp: (s) => `表单发送失败（错误 ${s}）。请重试，或直接联系我们。`,
    errNetwork: "表单发送失败——请检查网络连接，或直接联系我们。",
  },

  gate: {
    forget: "不是你本人？在此设备上清除我的信息", title: "解锁全部下载。",
    text: "只需填写一个简短表单，此设备会记住 30 天。", button: "解锁下载",
  },

  downloads: {
    title: "下载", h1: "下载。", desc: (brand) => `${brand} 产品数据及每个系列的 A4 规格书。`,
    lead: ["每个系列都有 A4 规格书，可打印或存为 PDF；", "全部产品数据另有表格可下载。"],
    data: "产品数据——全部系列",
    dataMeta: (s, m, v) => `CSV · ${s} 个系列 · ${m} 个型号 · ${v} 行 · 可用 Excel、Numbers 和 WPS 打开`,
    csv: "下载 CSV", sheets: "规格书。", sheetsText: "A4 格式，可直接打印或存为 PDF。",
    count: (n) => `${n} 份`, view: "查看规格书",
  },

  csv: { category: "分类", type: "类型", series: "系列", model: "型号", powerOptions: "可选功率", page: "网页" },

  about: {
    title: "关于我们", eyebrow: (b) => `关于 ${b}`,
    desc: (b) => `${b}：2014 年成立于中山古镇，集 LED 建筑照明的设计、研发、生产、销售和服务于一体。`,
    how: "我们如何工作。", certs: "认证", warranty: "质保", office: "公司地址", factory: "工厂地址",
    locations: "地址", contact: "联系我们", browse: "浏览产品",
  },

  contact: {
    title: "联系我们", h1: "联系我们。", desc: (b, phone) => `联系 ${b}：电话 ${phone}、微信，或给我们留言。`,
    lead: ["告诉我们你的项目——", "我们会通过电子邮件回复。"], send: "给我们留言。", sendBtn: "发送留言",
    phone: "电话", whatsapp: "WhatsApp 联系", wechat: "微信", scan: "用微信扫码，与我们的团队沟通。",
    office: "公司地址", factory: "工厂地址", hello: "您好 CALLSI，我想咨询你们的照明产品。",
  },

  notFound: { title: "找不到这个页面。", text: "链接可能已过期，或产品已移动。", browse: "浏览产品", home: "首页" },

  qty: { label: "数量", dec: "减少数量", inc: "增加数量" },
};

const ru: Dict = {
  htmlLang: "ru", ogLocale: "ru_RU", numberLocale: "ru-RU", langName: "Русский",
  skip: "Перейти к содержанию",
  nav: { products: "Продукция", downloads: "Загрузки", about: "О компании", contact: "Контакты", specList: "Спецификация",
    main: "Главное меню", language: "Язык" },
  homeAria: (brand) => `${brand} — главная`,
  specListAria: (n) => `Спецификация, позиций: ${n}`,
  openMenu: "Открыть меню", closeMenu: "Закрыть меню",

  footer: {
    note: (brand, certs, warranty) => `Характеристики и изображения взяты из каталога ${brand}. Сертификаты: ${certs}. Гарантия ${warranty}.`,
    categories: "Категории продукции", company: "Компания", aboutBrand: (b) => `О компании ${b}`, contact: "Контакты",
    office: "Офис", factory: "Завод", copyright: (y, name) => `© ${y} ${name}.`,
  },

  home: {
    title: "Светодиодное архитектурное и ландшафтное освещение",
    hero: "Светодиодное архитектурное и ландшафтное освещение.",
    lead: ["Линейные светильники, линейные прожекторы, прожекторы, пиксели, подводные, грунтовые, туннельные и промышленные светильники —",
      "разработаны и произведены в Гучжэне, Чжуншань."],
    browse: "Смотреть продукцию", buildList: "Составить спецификацию", highlights: "Главное.",
    range: "Ассортимент", productSeries: "серий продукции",
    modelsIn: (m, s) => `${m} моделей в ${s} категориях`,
    certified: "Сертификаты", warranty: "Гарантия", patented: "Запатентованный дизайн", learnMore: "Подробнее",
    factory: "Завод", location: "Гучжэнь, Чжуншань, Гуандун, Китай",
    control: "Питание и управление", controlTitle: "Двухпроводное диммирование и настройка цвета во всём диапазоне ЦТ.",
    controlText: "По силовой линии, без отдельной сигнальной проводки — сценарии, расписания и удалённое управление по 4G из мобильного приложения.",
    explore: "Весь ассортимент.", allProducts: "Вся продукция",
    cta: "Планируете проект?", ctaLead: ["Добавьте модели в спецификацию, распечатайте её на A4 или", "отправьте нам для расчёта цены."],
    startList: "Начать спецификацию", contactUs: "Связаться с нами",
  },
  series: (n) => `серий: ${n}`,

  cct: {
    eyebrow: "Цветовая температура", title: "Полный диапазон ЦТ.", range: "От 1800K до 24000K.",
    tone: { warm: "Тёплый белый", neutral: "Нейтральный белый", cool: "Холодный белый", blue: "Голубовато-белый" },
    label: "Цветовая температура в кельвинах", valueText: (k, tone) => `${k} кельвинов, ${tone}`,
    presets: "Цветовые температуры из каталога",
    note: "Риски отмечают цветовые температуры, указанные в каталоге. Цвет на экране передан приблизительно.",
  },

  products: {
    title: "Продукция", h1: "Продукция.",
    lead: (brand) => [`Все серии и модели из каталога ${brand} —`, "с характеристиками как в каталоге."],
    desc: (brand) => `Все серии светодиодного освещения ${brand} — линейные светильники, линейные прожекторы, прожекторы, пиксели, подводные, грунтовые, туннельные и промышленные светильники, с полными техническими характеристиками.`,
    categories: "Категории", all: "Вся продукция", search: "Поиск по названию или модели", searchPh: "Поиск моделей, напр. JLS-XQL",
    type: "Тип", allTypes: "Все типы", ip: "Степень защиты", allIps: "Любая степень защиты", voltage: "Напряжение",
    allVoltages: "Любое напряжение", control: "Управление", allControls: "Любое управление", clear: "Сбросить фильтры",
    none: "Нет серий, подходящих под эти фильтры.", showAll: "Показать всю продукцию", patented: "Запатентованный дизайн",
  },

  product: {
    describe: (name, models, brand, bits) => `${name} ${models}, ${brand}${bits ? ` — ${bits}` : ""}. Полные технические характеристики.`,
    kind: { product: "Изделие", detail: "Деталь", "dimension-drawing": "Размеры" },
    cctChart: "Цветовые температуры из таблицы каталога", cctAlt: "цветовая температура",
    overview: "Обзор", techSpecs: "Характеристики", compare: "Сравнить", addToList: "В список", local: "Изделие",
    breadcrumb: "Навигационная цепочка",
    footnote: (brand, certs, warranty) => `Характеристики как в каталоге ${brand}. Сертификаты: ${certs}. Гарантия ${warranty}.`,
    moreIn: (t) => `Ещё в разделе «${t}».`, seeAll: "Смотреть все",
    pickLead: { power: "Мощность.", dimensions: "Размер.", moduleSize: "Размер.", cutout: "Размер.", beamAngle: "Угол луча." },
    modelLead: "Модель.", whichOne: "Какая подходит для вашего проекта?", powerLead: "Мощность.", chooseWattage: "Выберите мощность.",
    qtyLead: "Количество.", howMany: "Сколько нужно для проекта?", selection: "Ваш выбор", qty: (n) => `Кол-во ${n}`,
    added: "Добавлено в спецификацию", add: "Добавить в спецификацию", addedAria: (m) => `${m} добавлено в вашу спецификацию.`,
    review: "Открыть спецификацию", ask: "Задать вопрос", sheet: "Техлист (A4)", model: "Модель",
    oneOf: (n) => `Один из вариантов (всего ${n}).`, compareAll: "Сравнить все", details: "Подробности",
    noData: "Других технических данных по этой модели в каталоге нет.", seeOverview: "Смотреть обзор",
    askDetails: "Спросить у нас", other: "Прочее",
    compareTitle: (n) => [`Сравнение всех вариантов (${n})`, "."],
    compareTitleOf: (n) => [`Сравнение всех вариантов (${n}) модели `, "."],
    select: "Выбрать", selected: "Выбрано", cutout: (v) => `вырез ${v}`,
    wa: (name, model, power, qty) => `Здравствуйте, CALLSI! Меня интересует ${name} — ${model}${power ? ` (${power})` : ""}, количество ${qty}.`,
    images: "Изображения изделия", slide: (j, n, k) => `${j} из ${n}: ${k}`,
    chooseImage: "Выберите изображение", showImage: (j, k) => `Показать изображение ${j}: ${k}`,
  },

  specGroups: { Electrical: "Электрические", Light: "Свет", Control: "Управление", "Size and construction": "Размеры и конструкция",
    Environment: "Условия эксплуатации", Notes: "Примечания" },
  specLabels: {
    model: "Модель", power: "Мощность", voltage: "Напряжение", lightColour: "Цвет свечения / ЦТ", control: "Управление",
    operatingTemp: "Рабочая температура", beamAngle: "Угол луча", ledChips: "Светодиоды", dimensions: "Размеры",
    moduleSize: "Размер модуля", cutout: "Монтажный вырез", ipRating: "Степень защиты", material: "Материал", notes: "Примечания",
    recommendedVoltage: "Рекомендуемое рабочее напряжение", powerFactor: "Коэффициент мощности (тип.)",
    inputVoltageRange: "Диапазон входного напряжения", inputCurrent: "Входной ток", efficiency: "КПД (тип.)",
    maxInputPower: "Макс. входная мощность", defaultCurrent: "Ток по умолчанию", maxCaseTemp: "Макс. температура корпуса",
    thd: "КНИ (тип.)",
  },
  valueWords: [[/^(.+?) to (.+)$/, "от $1 до $2"], [/\bOD\b/g, "нар."], [/\bID\b/g, "внутр."]],

  sheet: {
    title: (m) => `Техлист ${m}`, desc: (name, models) => `Технический лист A4: ${name} ${models}.`,
    back: "← Назад к изделию", print: "Печать / сохранить в PDF", dimensions: "размеры",
    footnote: (brand, certs, warranty) => `Характеристики как в каталоге ${brand}. ${certs} · Гарантия ${warranty}.`,
  },

  list: {
    title: "Спецификация", h1: "Ваша спецификация.", desc: "Выбранные изделия — распечатайте, скопируйте или отправьте для расчёта цены.",
    lead: ["Распечатайте на A4, скопируйте или", "отправьте нам для расчёта цены."],
    heading: (site) => `Спецификация — ${site}`,
    line: (n, model, power, name, qty, note) =>
      `${n}. ${model}${power ? ` (${power})` : ""} — ${name} — кол-во ${qty}${note ? ` — ${note}` : ""}`,
    empty: "Ваша спецификация пуста.", emptyText: "Откройте изделие, выберите модель и нажмите «Добавить в спецификацию».",
    browse: "Смотреть продукцию", printed: (phone, d) => `${phone} · напечатано ${d}`,
    gone: "Это изделие больше не представлено.", noteFor: (m) => `Примечание к ${m}`, thisItem: "этой позиции",
    addNote: "Добавить примечание", note: (n) => `Примечание: ${n}`, qty: (n) => `Кол-во ${n}`, remove: "Удалить",
    removeAria: (m) => `Удалить ${m}`, item: "позицию", summary: "Итого", products: "Изделий",
    total: "Общее количество", quote: "Запросить цену", print: "Печать A4", copied: "Скопировано", copy: "Копировать текстом",
    whatsapp: "Отправить в WhatsApp", confirmClear: "Удалить все позиции из спецификации?", clear: "Очистить спецификацию",
    local: "Спецификация хранится только в этом браузере.", quoteTitle: "Запросить цену.",
    quoteText: (n, total) => `Мы ответим по электронной почте. Ваша спецификация (изделий: ${n}, всего ${total} шт.) будет приложена автоматически.`,
    send: "Отправить запрос",
  },

  form: {
    name: "Имя", email: "Эл. почта", company: "Компания", country: "Страна или регион", phone: "Телефон или WhatsApp",
    message: "Сообщение — проект, количество, вопросы", optional: " (необязательно)",
    errBoth: "Укажите имя и корректный адрес эл. почты.", errName: "Укажите имя.",
    errEmail: "Укажите корректный адрес эл. почты.", thanks: "Спасибо! Ваше сообщение отправлено.",
    reply: "Мы ответим по электронной почте.", sending: "Отправка…", send: "Отправить",
    errNone: "Онлайн-формы пока не подключены. Пожалуйста, позвоните или напишите нам.",
    errHttp: (s) => `Не удалось отправить форму (ошибка ${s}). Попробуйте ещё раз или свяжитесь с нами напрямую.`,
    errNetwork: "Не удалось отправить форму — проверьте подключение к интернету или свяжитесь с нами напрямую.",
  },

  gate: {
    forget: "Это не вы? Забыть мои данные на этом устройстве", title: "Откройте все загрузки.",
    text: "Одна короткая форма. Устройство запомнит её на 30 дней.", button: "Открыть загрузки",
  },

  downloads: {
    title: "Загрузки", h1: "Загрузки.", desc: (brand) => `Данные о продукции ${brand} и технические листы A4 для каждой серии.`,
    lead: ["Технический лист A4 для каждой серии — распечатайте или сохраните в PDF —", "и весь ассортимент в виде таблицы."],
    data: "Данные о продукции — все серии",
    dataMeta: (s, m, v) => `CSV · серий: ${s} · моделей: ${m} · строк: ${v} · открывается в Excel, Numbers и WPS`,
    csv: "Скачать CSV", sheets: "Технические листы.", sheetsText: "Формат A4 — для печати или сохранения в PDF.",
    count: (n) => `листов: ${n}`, view: "Открыть лист",
  },

  csv: { category: "Категория", type: "Тип", series: "Серия", model: "Модель", powerOptions: "Варианты мощности", page: "Веб-страница" },

  about: {
    title: "О компании", eyebrow: (b) => `О компании ${b}`,
    desc: (b) => `${b}: основана в 2014 году в Гучжэне (Чжуншань) — проектирование, разработка, производство, продажа и сервис светодиодного архитектурного освещения.`,
    how: "Как мы работаем.", certs: "Сертификаты", warranty: "Гарантия", office: "Офис", factory: "Завод",
    locations: "Адреса", contact: "Связаться с нами", browse: "Смотреть продукцию",
  },

  contact: {
    title: "Контакты", h1: "Контакты.", desc: (b, phone) => `Свяжитесь с ${b}: телефон ${phone}, WeChat или сообщение через сайт.`,
    lead: ["Расскажите о вашем проекте —", "мы ответим по электронной почте."], send: "Написать нам.", sendBtn: "Отправить сообщение",
    phone: "Телефон", whatsapp: "Написать в WhatsApp", wechat: "WeChat", scan: "Отсканируйте в WeChat, чтобы связаться с нашей командой.",
    office: "Офис", factory: "Завод", hello: "Здравствуйте, CALLSI! Хочу узнать о вашей светотехнике.",
  },

  notFound: { title: "Такой страницы нет.", text: "Ссылка могла устареть, или изделие переместили.",
    browse: "Смотреть продукцию", home: "Главная" },

  qty: { label: "Количество", dec: "Уменьшить количество", inc: "Увеличить количество" },
};

export const UI = { en, zh, ru } as const;
