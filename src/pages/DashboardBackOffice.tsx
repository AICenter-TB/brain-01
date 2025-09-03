import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { 
  Search, 
  RefreshCw, 
  Settings, 
  FileText, 
  ChevronDown,
  Briefcase,
  Folder,
  Users,
  ArrowRight,
  PlusCircle,
  Brain,
  TrendingUp,
  Shield
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const DashboardBackOffice = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("Agentes IA");
  const [searchTerm, setSearchTerm] = useState("");
  const [stage, setStage] = useState("Todos os estágios");
  const [sortBy, setSortBy] = useState("Última atualização");
  const [projectSearch, setProjectSearch] = useState("");

  // Mock data
  const mockData = {
    stats: { total: 20, aprovados: 4, aguardando: 16, incompletas: 0 },
    deadlines: [
      { nome: "Transformação Digital", pct: 72 },
      { nome: "Open Innovation", pct: 38 },
      { nome: "Estratégia", pct: 24 }
    ],
    agentes: [
      { categoria: "Diagnóstico Interno", setembro: 65, outubro: 52, novembro: 48, dezembro: 60 },
      { categoria: "Benchmark", setembro: 40, outubro: 45, novembro: 50, dezembro: 55 },
      { categoria: "Business", setembro: 30, outubro: 62, novembro: 58, dezembro: 64 },
      { categoria: "Marketing", setembro: 55, outubro: 50, novembro: 42, dezembro: 70 },
      { categoria: "BackOffice", setembro: 35, outubro: 48, novembro: 44, dezembro: 52 }
    ],
    quick: {
      projetosAtivos: 8, propostasCriadas: 24, documentos: 156, usuarios: 12
    }
  };

  const tabs = ["Agentes IA", "Ferramentas", "Configurações"];

  const actionCards = [
    {
      icon: <PlusCircle className="w-8 h-8" />,
      title: "Nova Proposta",
      description: "Criar proposta colaborativa",
      route: "/propostas/nova"
    },
    {
      icon: <Brain className="w-8 h-8" />,
      title: "Gestão de conhecimento",
      description: "Organizar informações",
      route: "/conhecimento"
    },
    {
      icon: <TrendingUp className="w-8 h-8" />,
      title: "Marketing Digital",
      description: "Estratégias de marketing",
      route: "/marketing"
    },
    {
      icon: <Shield className="w-8 h-8" />,
      title: "Painel Administrativo",
      description: "Ajustes do sistema",
      route: "/admin"
    }
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* Fixed Header */}
      <div className="sticky top-0 z-50 bg-white border-b border-border shadow-sm">
        <div className="container mx-auto max-w-7xl px-6 py-4">
          <div className="flex items-center justify-between">
            {/* Logo */}
            <div className="flex items-center gap-2">
              <Brain className="w-8 h-8 text-primary" />
              <span className="text-xl font-bold text-foreground">BRAIN – BackOffice</span>
            </div>

            {/* Search */}
            <div className="flex-1 max-w-md mx-8">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  placeholder="Buscar configurações..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon">
                <RefreshCw className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="icon">
                <Settings className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 md:px-6 lg:px-8">
        {/* Header Section */}
        <div className="mb-8 text-center">
          <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-slate-900 mb-2">
            Bem-vindo ao Dashboard BackOffice
          </h1>
          <p className="text-slate-500 max-w-2xl mx-auto mt-2">
            Centralize a gestão de documentos, conhecimento e estratégias de marketing em um só lugar
          </p>

          {/* Segmented Control */}
          <div className="mx-auto mt-6 flex w-full max-w-xl rounded-full bg-slate-100 p-1">
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`
                  flex-1 h-10 rounded-full text-sm font-medium transition-colors
                  ${activeTab === tab 
                    ? "rounded-full bg-white shadow text-slate-900" 
                    : "rounded-full text-slate-600 hover:text-slate-900"
                  }
                `}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Find Project Card */}
        <Card className="mb-6 md:mb-8 rounded-2xl p-6 md:p-7 shadow-sm bg-white border border-slate-200 relative">
          <CardContent className="p-0">
            {/* Badge positioned at top right */}
            <div className="absolute top-6 right-6 md:top-7 md:right-7">
              <Badge className="text-xs bg-slate-100 text-slate-600 px-3 py-1 rounded-full border-0">
                Atualizado 2 horas atrás
              </Badge>
            </div>

            <div className="flex flex-col md:flex-row md:items-start gap-6">
              {/* Left column - Icon and text */}
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center">
                  <FileText className="w-6 h-6 text-slate-600" />
                </div>
                <div>
                  <h3 className="font-medium text-slate-900">Encontre um projeto</h3>
                  <p className="text-slate-500 text-sm">Acompanhe o progresso de suas propostas</p>
                </div>
              </div>

              {/* Right column - Controls */}
              <div className="flex-1">
                <div className="flex flex-col md:flex-row items-start md:items-end gap-4 md:gap-6">
                  <div className="flex flex-col w-full md:w-auto">
                    <label className="text-xs text-slate-500 mb-2" htmlFor="stage-select">Estágio</label>
                    <Select value={stage} onValueChange={setStage}>
                      <SelectTrigger className="w-full md:w-44 h-10" id="stage-select" aria-label="Selecionar estágio">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Todos os estágios">Todos os estágios</SelectItem>
                        <SelectItem value="Descoberta">Descoberta</SelectItem>
                        <SelectItem value="Elaboração">Elaboração</SelectItem>
                        <SelectItem value="Aprovação">Aprovação</SelectItem>
                        <SelectItem value="Entregue">Entregue</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col w-full md:w-auto">
                    <label className="text-xs text-slate-500 mb-2" htmlFor="sort-select">Ordenar por</label>
                    <Select value={sortBy} onValueChange={setSortBy}>
                      <SelectTrigger className="w-full md:w-44 h-10" id="sort-select" aria-label="Ordenar por">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Última atualização">Última atualização</SelectItem>
                        <SelectItem value="Deadline">Deadline</SelectItem>
                        <SelectItem value="A-Z">A-Z</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col w-full md:w-auto">
                    <label className="text-xs text-slate-500 mb-2" htmlFor="search-input">Buscar no título</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400 w-4 h-4" />
                      <Input
                        id="search-input"
                        placeholder="Digite para buscar..."
                        value={projectSearch}
                        onChange={(e) => setProjectSearch(e.target.value)}
                        className="pl-10 w-full md:w-52 h-10 focus-visible:ring-2 focus-visible:ring-indigo-500"
                        aria-label="Buscar projetos"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main Cards Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8 mb-6 md:mb-8">
          {/* Propostas Geradas */}
          <Card className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-lg font-semibold text-slate-900">Propostas Geradas</CardTitle>
              <p className="text-xs text-slate-500">Atualizado 2 horas atrás</p>
            </CardHeader>
            <CardContent className="p-0 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center">
                  <div className="h-16 w-16 md:h-18 md:w-18 rounded-full grid place-items-center shadow-[inset_0_-2px_0_rgba(0,0,0,0.04)] bg-slate-50 mx-auto mb-2">
                    <span className="text-xl font-semibold text-slate-700">{mockData.stats.total}</span>
                  </div>
                  <p className="text-xs text-slate-500">Total</p>
                </div>
                <div className="text-center">
                  <div className="h-16 w-16 md:h-18 md:w-18 rounded-full grid place-items-center shadow-[inset_0_-2px_0_rgba(0,0,0,0.04)] bg-green-50 mx-auto mb-2">
                    <span className="text-xl font-semibold text-green-700">{mockData.stats.aprovados}</span>
                  </div>
                  <p className="text-xs text-slate-500">Aprovados</p>
                </div>
                <div className="text-center">
                  <div className="h-16 w-16 md:h-18 md:w-18 rounded-full grid place-items-center shadow-[inset_0_-2px_0_rgba(0,0,0,0.04)] bg-amber-50 mx-auto mb-2">
                    <span className="text-xl font-semibold text-amber-700">{mockData.stats.aguardando}</span>
                  </div>
                  <p className="text-xs text-slate-500">Aguardando</p>
                </div>
                <div className="text-center">
                  <div className="h-16 w-16 md:h-18 md:w-18 rounded-full grid place-items-center shadow-[inset_0_-2px_0_rgba(0,0,0,0.04)] bg-slate-50 mx-auto mb-2">
                    <span className="text-xl font-semibold text-slate-500">{mockData.stats.incompletas}</span>
                  </div>
                  <p className="text-xs text-slate-500">Incompletas</p>
                </div>
              </div>
              <Button 
                onClick={() => navigate('/propostas')}
                className="w-full rounded-xl px-5 py-3 font-medium bg-pink-600 hover:bg-pink-700 text-white transition-colors focus-visible:ring-2 focus-visible:ring-indigo-500"
              >
                Acesse a lista de propostas →
              </Button>
            </CardContent>
          </Card>

          {/* Deadlines */}
          <Card className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-lg font-semibold text-slate-900">Deadlines</CardTitle>
            </CardHeader>
            <CardContent className="p-0 space-y-4">
              {mockData.deadlines.map((item, index) => (
                <div key={index} className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium text-slate-900">{item.nome}</span>
                    <span className="text-sm text-slate-500">{item.pct}%</span>
                  </div>
                  <div className="w-full bg-slate-200 rounded-full h-2">
                    <div 
                      className="bg-indigo-700 h-2 rounded-full transition-all duration-300" 
                      style={{width: `${item.pct}%`}}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Acompanhamento de utilização de agentes */}
          <Card className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200">
            <CardHeader className="p-0 pb-4">
              <CardTitle className="text-lg font-semibold text-slate-900">Acompanhamento de utilização de agentes</CardTitle>
              <p className="text-xs text-slate-500">Atualizado 2 horas atrás</p>
            </CardHeader>
            <CardContent className="p-0">
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mockData.agentes} margin={{ top: 10, right: 10, left: 0, bottom: 60 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis 
                      dataKey="categoria" 
                      fontSize={11}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                      tick={{ fill: '#64748B' }}
                    />
                    <YAxis fontSize={11} tick={{ fill: '#64748B' }} />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: 'white', 
                        border: '1px solid #E2E8F0',
                        borderRadius: '8px',
                        fontSize: '12px'
                      }} 
                    />
                    <Legend 
                      wrapperStyle={{ 
                        paddingTop: '16px',
                        fontSize: '12px'
                      }}
                    />
                    <Bar dataKey="setembro" fill="#6366F1" name="Setembro" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="outubro" fill="#F97316" name="Outubro" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="novembro" fill="#F59E0B" name="Novembro" radius={[2, 2, 0, 0]} />
                    <Bar dataKey="dezembro" fill="#10B981" name="Dezembro" radius={[2, 2, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Informações Rápidas */}
        <div className="mb-6 md:mb-8">
          <h2 className="text-xl font-semibold text-slate-900 mb-6">Informações Rápidas</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            <Card className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200">
              <CardContent className="p-0 text-center">
                <Briefcase className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <div className="text-2xl font-bold text-slate-900">{mockData.quick.projetosAtivos}</div>
                <p className="text-sm text-slate-500">Projetos Ativos</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200">
              <CardContent className="p-0 text-center">
                <FileText className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <div className="text-2xl font-bold text-slate-900">{mockData.quick.propostasCriadas}</div>
                <p className="text-sm text-slate-500">Propostas Criadas</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200">
              <CardContent className="p-0 text-center">
                <Folder className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <div className="text-2xl font-bold text-slate-900">{mockData.quick.documentos}</div>
                <p className="text-sm text-slate-500">Documentos</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200">
              <CardContent className="p-0 text-center">
                <Users className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <div className="text-2xl font-bold text-slate-900">{mockData.quick.usuarios}</div>
                <p className="text-sm text-slate-500">Usuários</p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Acesso Rápido */}
        <div>
          <h2 className="text-xl font-semibold text-slate-900 mb-6">Acesso Rápido</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
            {actionCards.map((card, index) => (
              <Card 
                key={index} 
                className="rounded-2xl p-6 shadow-sm bg-white border border-slate-200 hover:shadow-md transition-shadow cursor-pointer group focus-within:ring-2 focus-within:ring-indigo-500"
                onClick={() => navigate(card.route)}
                tabIndex={0}
                role="button"
                aria-label={`Navegar para ${card.title}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(card.route);
                  }
                }}
              >
                <CardContent className="p-0 text-center">
                  <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:bg-slate-200 transition-colors">
                    <div className="text-slate-600">
                      {card.icon}
                    </div>
                  </div>
                  <h3 className="font-semibold text-slate-900 mb-2">{card.title}</h3>
                  <p className="text-sm text-slate-500">{card.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardBackOffice;