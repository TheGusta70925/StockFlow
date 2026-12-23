import avatarMariana from '../assets/images/avatar_mariana_1798026697275.jpg';
import prodHeadphones from '../assets/images/prod_bluetooth_headphones_1798026698780.jpg';
import prodCharger20w from '../assets/images/prod_charger_20w_1798026692932.jpg';
import prodLaptopStand from '../assets/images/prod_laptop_stand_1798026693830.jpg';
import prodUsbcCable from '../assets/images/prod_usbc_cable_1798026692929.jpg';
import sidebarBoxes from '../assets/images/sidebar_boxes_illustration_1798026691566.jpg';

const ASSETS = {
  sidebarBoxes,
  avatarMariana,
  prodUsbcCable,
  prodCharger20w,
  prodHeadphones,
  prodLaptopStand
};
const WAREHOUSE_OPTIONS = [
  "Dep\xF3sito Central",
  "Dep\xF3sito 2",
  "Todos os Dep\xF3sitos"
];
const PRODUCT_CATEGORIES = [
  "Cabos e Conectividade",
  "Energia e Carga",
  "\xC1udio",
  "Ergonomia",
  "Perif\xE9ricos",
  "Armazenamento",
  "Acess\xF3rios"
];
const INITIAL_SETTINGS = {
  theme: "light",
  defaultWarehouse: "Dep\xF3sito Central",
  lowStockAlerts: true,
  autoApproveLimit: 5,
  userName: "Mariana Costa",
  userRole: "Admin",
  userEmail: "mariana.costa@stockflow.com.br",
  companyName: "StockFlow Brasil"
};
const INITIAL_PRODUCTS = [
  {
    id: "prod-cab-001",
    sku: "CAB-001",
    name: "Cabo USB-C 1m",
    category: "Cabos e Conectividade",
    warehouse: "Dep\xF3sito Central",
    quantity: 0,
    minStock: 20,
    unitPrice: 39.9,
    location: "Corredor A \xB7 Prateleira 2",
    imageUrl: ASSETS.prodUsbcCable,
    updatedAt: "24/05/2025 09:15"
  },
  {
    id: "prod-car-020",
    sku: "CAR-020",
    name: "Carregador 20W",
    category: "Energia e Carga",
    warehouse: "Dep\xF3sito Central",
    quantity: 3,
    minStock: 15,
    unitPrice: 89,
    location: "Corredor A \xB7 Prateleira 4",
    imageUrl: ASSETS.prodCharger20w,
    updatedAt: "24/05/2025 11:02"
  },
  {
    id: "prod-fon-045",
    sku: "FON-045",
    name: "Fone Bluetooth",
    category: "\xC1udio",
    warehouse: "Dep\xF3sito Central",
    quantity: 2,
    minStock: 10,
    unitPrice: 349,
    location: "Corredor B \xB7 Prateleira 1",
    imageUrl: ASSETS.prodHeadphones,
    updatedAt: "23/05/2025 16:40"
  },
  {
    id: "prod-sup-012",
    sku: "SUP-012",
    name: "Suporte para Notebook",
    category: "Ergonomia",
    warehouse: "Dep\xF3sito Central",
    quantity: 1,
    minStock: 8,
    unitPrice: 179,
    location: "Corredor C \xB7 Prateleira 3",
    imageUrl: ASSETS.prodLaptopStand,
    updatedAt: "23/05/2025 14:20"
  },
  {
    id: "prod-tec-030",
    sku: "TEC-030",
    name: "Teclado Mec\xE2nico",
    category: "Perif\xE9ricos",
    warehouse: "Dep\xF3sito Central",
    quantity: 4,
    minStock: 12,
    unitPrice: 429,
    location: "Corredor C \xB7 Prateleira 1",
    illustration: "keyboard",
    updatedAt: "22/05/2025 10:05"
  },
  {
    id: "prod-mou-018",
    sku: "MOU-018",
    name: "Mouse Sem Fio Ergon\xF4mico",
    category: "Perif\xE9ricos",
    warehouse: "Dep\xF3sito Central",
    quantity: 28,
    minStock: 15,
    unitPrice: 159,
    location: "Corredor C \xB7 Prateleira 2",
    illustration: "mouse",
    updatedAt: "22/05/2025 08:40"
  },
  {
    id: "prod-hub-009",
    sku: "HUB-009",
    name: "Hub USB-C 7 em 1",
    category: "Cabos e Conectividade",
    warehouse: "Dep\xF3sito Central",
    quantity: 6,
    minStock: 10,
    unitPrice: 219,
    location: "Corredor A \xB7 Prateleira 3",
    illustration: "hub",
    updatedAt: "21/05/2025 17:12"
  },
  {
    id: "prod-ssd-051",
    sku: "SSD-051",
    name: "SSD NVMe 1TB",
    category: "Armazenamento",
    warehouse: "Dep\xF3sito 2",
    quantity: 42,
    minStock: 12,
    unitPrice: 549,
    location: "Setor D \xB7 Cofre 1",
    illustration: "ssd",
    updatedAt: "21/05/2025 15:30"
  },
  {
    id: "prod-web-024",
    sku: "WEB-024",
    name: "Webcam Full HD 1080p",
    category: "Perif\xE9ricos",
    warehouse: "Dep\xF3sito 2",
    quantity: 4,
    minStock: 10,
    unitPrice: 269,
    location: "Setor B \xB7 Prateleira 5",
    illustration: "webcam",
    updatedAt: "21/05/2025 11:20"
  },
  {
    id: "prod-mon-072",
    sku: "MON-072",
    name: 'Monitor 27" IPS QHD',
    category: "Perif\xE9ricos",
    warehouse: "Dep\xF3sito 2",
    quantity: 19,
    minStock: 8,
    unitPrice: 1690,
    location: "Setor E \xB7 Rack 2",
    illustration: "monitor",
    updatedAt: "20/05/2025 14:45"
  },
  {
    id: "prod-bag-014",
    sku: "BAG-014",
    name: 'Mochila para Notebook 16"',
    category: "Acess\xF3rios",
    warehouse: "Dep\xF3sito 2",
    quantity: 31,
    minStock: 10,
    unitPrice: 239,
    location: "Setor A \xB7 Prateleira 4",
    illustration: "bag",
    updatedAt: "20/05/2025 09:50"
  },
  {
    id: "prod-cab-002",
    sku: "CAB-002",
    name: "Cabo HDMI 2.1 2m",
    category: "Cabos e Conectividade",
    warehouse: "Dep\xF3sito 2",
    quantity: 0,
    minStock: 15,
    unitPrice: 74.9,
    location: "Setor A \xB7 Prateleira 2",
    imageUrl: ASSETS.prodUsbcCable,
    updatedAt: "19/05/2025 16:05"
  },
  {
    id: "prod-car-040",
    sku: "CAR-040",
    name: "Carregador GaN 65W",
    category: "Energia e Carga",
    warehouse: "Dep\xF3sito 2",
    quantity: 22,
    minStock: 12,
    unitPrice: 199,
    location: "Setor C \xB7 Prateleira 1",
    imageUrl: ASSETS.prodCharger20w,
    updatedAt: "19/05/2025 13:15"
  },
  {
    id: "prod-fon-088",
    sku: "FON-088",
    name: "Headset Corporativo USB",
    category: "\xC1udio",
    warehouse: "Dep\xF3sito 2",
    quantity: 3,
    minStock: 8,
    unitPrice: 289,
    location: "Setor B \xB7 Prateleira 2",
    imageUrl: ASSETS.prodHeadphones,
    updatedAt: "18/05/2025 18:00"
  }
];
const INITIAL_MOVEMENTS = [
  {
    id: 1,
    dateTime: "24/05/2025 09:15",
    timestamp: new Date(2025, 4, 24, 9, 15).getTime(),
    type: "entrada",
    productId: "prod-cab-001",
    productName: "Cabo USB-C 1m",
    sku: "CAB-001",
    warehouse: "Dep\xF3sito Central",
    quantity: 50,
    balanceBefore: 120,
    balanceAfter: 170,
    reference: "NF 45821",
    responsible: "Mariana Costa"
  },
  {
    id: 2,
    dateTime: "24/05/2025 11:02",
    timestamp: new Date(2025, 4, 24, 11, 2).getTime(),
    type: "saida",
    productId: "prod-car-020",
    productName: "Carregador 20W",
    sku: "CAR-020",
    warehouse: "Dep\xF3sito Central",
    quantity: 8,
    balanceBefore: 15,
    balanceAfter: 7,
    reference: "REQ-1023",
    responsible: "Carlos Lima"
  },
  {
    id: 3,
    dateTime: "23/05/2025 16:40",
    timestamp: new Date(2025, 4, 23, 16, 40).getTime(),
    type: "entrada",
    productId: "prod-fon-045",
    productName: "Fone Bluetooth",
    sku: "FON-045",
    warehouse: "Dep\xF3sito 2",
    quantity: 20,
    balanceBefore: 30,
    balanceAfter: 50,
    reference: "NF 45807",
    responsible: "Mariana Costa"
  },
  {
    id: 4,
    dateTime: "23/05/2025 14:20",
    timestamp: new Date(2025, 4, 23, 14, 20).getTime(),
    type: "saida",
    productId: "prod-sup-012",
    productName: "Suporte para Notebook",
    sku: "SUP-012",
    warehouse: "Dep\xF3sito Central",
    quantity: 5,
    balanceBefore: 10,
    balanceAfter: 5,
    reference: "REQ-1018",
    responsible: "Ana Beatriz"
  },
  {
    id: 5,
    dateTime: "22/05/2025 10:05",
    timestamp: new Date(2025, 4, 22, 10, 5).getTime(),
    type: "entrada",
    productId: "prod-tec-030",
    productName: "Teclado Mec\xE2nico",
    sku: "TEC-030",
    warehouse: "Dep\xF3sito 2",
    quantity: 15,
    balanceBefore: 25,
    balanceAfter: 40,
    reference: "NF 45790",
    responsible: "Carlos Lima"
  },
  {
    id: 6,
    dateTime: "21/05/2025 17:12",
    timestamp: new Date(2025, 4, 21, 17, 12).getTime(),
    type: "saida",
    productId: "prod-hub-009",
    productName: "Hub USB-C 7 em 1",
    sku: "HUB-009",
    warehouse: "Dep\xF3sito Central",
    quantity: 6,
    balanceBefore: 12,
    balanceAfter: 6,
    reference: "REQ-1012",
    responsible: "Rafael Souza"
  },
  {
    id: 7,
    dateTime: "21/05/2025 15:30",
    timestamp: new Date(2025, 4, 21, 15, 30).getTime(),
    type: "entrada",
    productId: "prod-ssd-051",
    productName: "SSD NVMe 1TB",
    sku: "SSD-051",
    warehouse: "Dep\xF3sito 2",
    quantity: 25,
    balanceBefore: 17,
    balanceAfter: 42,
    reference: "NF 45764",
    responsible: "Mariana Costa"
  },
  {
    id: 8,
    dateTime: "20/05/2025 14:45",
    timestamp: new Date(2025, 4, 20, 14, 45).getTime(),
    type: "saida",
    productId: "prod-mon-072",
    productName: 'Monitor 27" IPS QHD',
    sku: "MON-072",
    warehouse: "Dep\xF3sito 2",
    quantity: 4,
    balanceBefore: 23,
    balanceAfter: 19,
    reference: "REQ-1009",
    responsible: "Fernanda Alves"
  },
  {
    id: 9,
    dateTime: "20/05/2025 09:50",
    timestamp: new Date(2025, 4, 20, 9, 50).getTime(),
    type: "entrada",
    productId: "prod-bag-014",
    productName: 'Mochila para Notebook 16"',
    sku: "BAG-014",
    warehouse: "Dep\xF3sito 2",
    quantity: 18,
    balanceBefore: 13,
    balanceAfter: 31,
    reference: "NF 45742",
    responsible: "Ana Beatriz"
  },
  {
    id: 10,
    dateTime: "19/05/2025 11:25",
    timestamp: new Date(2025, 4, 19, 11, 25).getTime(),
    type: "saida",
    productId: "prod-mou-018",
    productName: "Mouse Sem Fio Ergon\xF4mico",
    sku: "MOU-018",
    warehouse: "Dep\xF3sito Central",
    quantity: 7,
    balanceBefore: 35,
    balanceAfter: 28,
    reference: "REQ-1004",
    responsible: "Lucas Mendes"
  }
];
const INITIAL_WITHDRAWALS = [
  {
    id: "w-1035",
    code: "REQ-1035",
    createdAt: "24/05/2025 11:40",
    productId: "prod-car-020",
    productName: "Carregador 20W",
    sku: "CAR-020",
    warehouse: "Dep\xF3sito Central",
    quantity: 2,
    requester: "Lucas Mendes",
    department: "TI Interna",
    status: "pendente",
    note: "Kit de integra\xE7\xE3o para novos analistas."
  },
  {
    id: "w-1034",
    code: "REQ-1034",
    createdAt: "24/05/2025 10:55",
    productId: "prod-mou-018",
    productName: "Mouse Sem Fio Ergon\xF4mico",
    sku: "MOU-018",
    warehouse: "Dep\xF3sito Central",
    quantity: 5,
    requester: "Camila Rocha",
    department: "Comercial",
    status: "pendente",
    note: "Reposi\xE7\xE3o da sala de reuni\xF5es."
  },
  {
    id: "w-1033",
    code: "REQ-1033",
    createdAt: "24/05/2025 09:30",
    productId: "prod-fon-045",
    productName: "Fone Bluetooth",
    sku: "FON-045",
    warehouse: "Dep\xF3sito Central",
    quantity: 1,
    requester: "Rafael Souza",
    department: "Suporte",
    status: "pendente"
  },
  {
    id: "w-1032",
    code: "REQ-1032",
    createdAt: "23/05/2025 17:18",
    productId: "prod-hub-009",
    productName: "Hub USB-C 7 em 1",
    sku: "HUB-009",
    warehouse: "Dep\xF3sito Central",
    quantity: 3,
    requester: "Fernanda Alves",
    department: "Produto",
    status: "pendente"
  },
  {
    id: "w-1031",
    code: "REQ-1031",
    createdAt: "23/05/2025 15:45",
    productId: "prod-tec-030",
    productName: "Teclado Mec\xE2nico",
    sku: "TEC-030",
    warehouse: "Dep\xF3sito Central",
    quantity: 2,
    requester: "Diego Martins",
    department: "Engenharia",
    status: "pendente"
  },
  {
    id: "w-1030",
    code: "REQ-1030",
    createdAt: "23/05/2025 13:12",
    productId: "prod-sup-012",
    productName: "Suporte para Notebook",
    sku: "SUP-012",
    warehouse: "Dep\xF3sito Central",
    quantity: 1,
    requester: "Juliana Prado",
    department: "Design",
    status: "pendente"
  },
  {
    id: "w-1029",
    code: "REQ-1029",
    createdAt: "23/05/2025 10:20",
    productId: "prod-ssd-051",
    productName: "SSD NVMe 1TB",
    sku: "SSD-051",
    warehouse: "Dep\xF3sito 2",
    quantity: 4,
    requester: "Carlos Lima",
    department: "Infraestrutura",
    status: "pendente"
  },
  {
    id: "w-1028",
    code: "REQ-1028",
    createdAt: "22/05/2025 16:50",
    productId: "prod-web-024",
    productName: "Webcam Full HD 1080p",
    sku: "WEB-024",
    warehouse: "Dep\xF3sito 2",
    quantity: 2,
    requester: "Ana Beatriz",
    department: "RH",
    status: "pendente"
  },
  {
    id: "w-1027",
    code: "REQ-1027",
    createdAt: "22/05/2025 14:05",
    productId: "prod-mon-072",
    productName: 'Monitor 27" IPS QHD',
    sku: "MON-072",
    warehouse: "Dep\xF3sito 2",
    quantity: 2,
    requester: "Pedro Henrique",
    department: "Design",
    status: "pendente"
  },
  {
    id: "w-1026",
    code: "REQ-1026",
    createdAt: "22/05/2025 11:30",
    productId: "prod-bag-014",
    productName: 'Mochila para Notebook 16"',
    sku: "BAG-014",
    warehouse: "Dep\xF3sito 2",
    quantity: 3,
    requester: "Beatriz Gomes",
    department: "Onboarding",
    status: "pendente"
  },
  {
    id: "w-1025",
    code: "REQ-1025",
    createdAt: "21/05/2025 16:10",
    productId: "prod-car-040",
    productName: "Carregador GaN 65W",
    sku: "CAR-040",
    warehouse: "Dep\xF3sito 2",
    quantity: 2,
    requester: "Tiago Ferreira",
    department: "Engenharia",
    status: "pendente"
  },
  {
    id: "w-1024",
    code: "REQ-1024",
    createdAt: "21/05/2025 12:40",
    productId: "prod-fon-088",
    productName: "Headset Corporativo USB",
    sku: "FON-088",
    warehouse: "Dep\xF3sito 2",
    quantity: 1,
    requester: "Sofia Ribeiro",
    department: "Atendimento",
    status: "pendente"
  },
  {
    id: "w-1023",
    code: "REQ-1023",
    createdAt: "24/05/2025 10:15",
    productId: "prod-car-020",
    productName: "Carregador 20W",
    sku: "CAR-020",
    warehouse: "Dep\xF3sito Central",
    quantity: 8,
    requester: "Carlos Lima",
    department: "Opera\xE7\xF5es",
    status: "concluida"
  },
  {
    id: "w-1022",
    code: "REQ-1022",
    createdAt: "23/05/2025 09:05",
    productId: "prod-mou-018",
    productName: "Mouse Sem Fio Ergon\xF4mico",
    sku: "MOU-018",
    warehouse: "Dep\xF3sito Central",
    quantity: 4,
    requester: "Camila Rocha",
    department: "Comercial",
    status: "aprovada"
  }
];
const CHART_SERIES = {
  "Dep\xF3sito Central": {
    "7d": {
      subtitle: "\xDAltimos 7 dias",
      totalEntradas: 1250,
      deltaEntradas: "+14%",
      totalSaidas: 980,
      deltaSaidas: "+6%",
      maxVal: 150,
      data: [
        { label: "Seg", entradas: 82, saidas: 69 },
        { label: "Ter", entradas: 105, saidas: 81 },
        { label: "Qua", entradas: 60, saidas: 74 },
        { label: "Qui", entradas: 118, saidas: 105 },
        { label: "Sex", entradas: 138, saidas: 147 },
        { label: "S\xE1b", entradas: 99, saidas: 78 },
        { label: "Dom", entradas: 58, saidas: 72 }
      ]
    },
    "30d": {
      subtitle: "\xDAltimos 30 dias",
      totalEntradas: 5120,
      deltaEntradas: "+18%",
      totalSaidas: 4190,
      deltaSaidas: "+11%",
      maxVal: 150,
      data: [
        { label: "Seg", entradas: 102, saidas: 87 },
        { label: "Ter", entradas: 123, saidas: 105 },
        { label: "Qua", entradas: 93, saidas: 83 },
        { label: "Qui", entradas: 132, saidas: 114 },
        { label: "Sex", entradas: 144, saidas: 135 },
        { label: "S\xE1b", entradas: 111, saidas: 96 },
        { label: "Dom", entradas: 78, saidas: 90 }
      ]
    }
  },
  "Dep\xF3sito 2": {
    "7d": {
      subtitle: "\xDAltimos 7 dias",
      totalEntradas: 840,
      deltaEntradas: "+9%",
      totalSaidas: 620,
      deltaSaidas: "+4%",
      maxVal: 150,
      data: [
        { label: "Seg", entradas: 64, saidas: 48 },
        { label: "Ter", entradas: 88, saidas: 62 },
        { label: "Qua", entradas: 52, saidas: 58 },
        { label: "Qui", entradas: 96, saidas: 79 },
        { label: "Sex", entradas: 112, saidas: 104 },
        { label: "S\xE1b", entradas: 71, saidas: 55 },
        { label: "Dom", entradas: 42, saidas: 49 }
      ]
    },
    "30d": {
      subtitle: "\xDAltimos 30 dias",
      totalEntradas: 3290,
      deltaEntradas: "+12%",
      totalSaidas: 2510,
      deltaSaidas: "+8%",
      maxVal: 150,
      data: [
        { label: "Seg", entradas: 79, saidas: 61 },
        { label: "Ter", entradas: 104, saidas: 82 },
        { label: "Qua", entradas: 72, saidas: 66 },
        { label: "Qui", entradas: 110, saidas: 94 },
        { label: "Sex", entradas: 128, saidas: 116 },
        { label: "S\xE1b", entradas: 86, saidas: 71 },
        { label: "Dom", entradas: 59, saidas: 63 }
      ]
    }
  },
  "Todos os Dep\xF3sitos": {
    "7d": {
      subtitle: "\xDAltimos 7 dias",
      totalEntradas: 2090,
      deltaEntradas: "+12%",
      totalSaidas: 1600,
      deltaSaidas: "+5%",
      maxVal: 150,
      data: [
        { label: "Seg", entradas: 95, saidas: 77 },
        { label: "Ter", entradas: 118, saidas: 92 },
        { label: "Qua", entradas: 74, saidas: 84 },
        { label: "Qui", entradas: 129, saidas: 112 },
        { label: "Sex", entradas: 146, saidas: 149 },
        { label: "S\xE1b", entradas: 108, saidas: 86 },
        { label: "Dom", entradas: 68, saidas: 78 }
      ]
    },
    "30d": {
      subtitle: "\xDAltimos 30 dias",
      totalEntradas: 8410,
      deltaEntradas: "+16%",
      totalSaidas: 6700,
      deltaSaidas: "+10%",
      maxVal: 150,
      data: [
        { label: "Seg", entradas: 114, saidas: 96 },
        { label: "Ter", entradas: 132, saidas: 112 },
        { label: "Qua", entradas: 102, saidas: 91 },
        { label: "Qui", entradas: 141, saidas: 122 },
        { label: "Sex", entradas: 150, saidas: 142 },
        { label: "S\xE1b", entradas: 118, saidas: 103 },
        { label: "Dom", entradas: 88, saidas: 95 }
      ]
    }
  }
};
const WAREHOUSE_KPI_BASELINES = {
  "Dep\xF3sito Central": {
    skus: 2450,
    units: 48230,
    reserves: 320,
    alerts: 18,
    skuDelta: "+12%",
    unitDelta: "+8%",
    resDelta: "+5%"
  },
  "Dep\xF3sito 2": {
    skus: 1380,
    units: 27640,
    reserves: 142,
    alerts: 7,
    skuDelta: "+7%",
    unitDelta: "+6%",
    resDelta: "+4%"
  },
  "Todos os Dep\xF3sitos": {
    skus: 3830,
    units: 75870,
    reserves: 462,
    alerts: 25,
    skuDelta: "+10%",
    unitDelta: "+7%",
    resDelta: "+5%"
  }
};
function getProductStatus(product) {
  if (product.quantity <= 0) return "esgotado";
  if (product.quantity < product.minStock) return "baixo";
  return "normal";
}
function formatBRNumber(value) {
  return value.toLocaleString("pt-BR");
}
function formatBRL(value) {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
function nowBRDateTime() {
  const now = /* @__PURE__ */ new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}
export {
  ASSETS,
  CHART_SERIES,
  INITIAL_MOVEMENTS,
  INITIAL_PRODUCTS,
  INITIAL_SETTINGS,
  INITIAL_WITHDRAWALS,
  PRODUCT_CATEGORIES,
  WAREHOUSE_KPI_BASELINES,
  WAREHOUSE_OPTIONS,
  formatBRL,
  formatBRNumber,
  getProductStatus,
  nowBRDateTime
};
