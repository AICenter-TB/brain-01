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
      <div className="container mx-auto max-w-7xl px-6 py-8">
        {/* Header Section */}
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-semibold text-foreground mb-2">
            Bem-vindo ao Dashboard BackOffice
          </h1>
          <p className="text-base text-muted-foreground mb-8">
            Centralize a gestão de documentos, conhecimento e estratégias de marketing em um só lugar
          </p>

          {/* Segmented Control */}
          <div className="inline-flex items-center bg-[hsl(var(--segment-bg))] p-1 rounded-full">
            {tabs.map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`
                  relative px-6 py-2 text-sm font-medium rounded-full transition-all duration-200
                  ${activeTab === tab 
                    ? "bg-[hsl(var(--segment-active))] text-foreground shadow-[var(--segment-active-shadow)]" 
                    : "text-muted-foreground hover:text-foreground"
                  }
                `}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Find Project Card */}
        <Card className="mb-8 rounded-2xl border border-border bg-card shadow-card">
          <CardContent className="p-8">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-primary/10 rounded-xl flex items-center justify-center">
                  <FileText className="w-7 h-7 text-primary" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-foreground mb-1">Encontre um projeto</h3>
                  <p className="text-sm text-muted-foreground">Acompanhe o progresso de suas propostas</p>
                </div>
              </div>

              <div className="flex flex-col gap-4">
                <Badge variant="outline" className="self-end text-xs bg-background border-border text-muted-foreground">
                  Atualizado 2 horas atrás
                </Badge>
                
                <div className="flex items-end gap-4">
                  <div className="flex flex-col">
                    <label className="text-xs font-medium text-muted-foreground mb-2">Estágio</label>
                    <Select value={stage} onValueChange={setStage}>
                      <SelectTrigger className="w-44 h-10">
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

                  <div className="flex flex-col">
                    <label className="text-xs font-medium text-muted-foreground mb-2">Ordenar por</label>
                    <Select value={sortBy} onValueChange={setSortBy}>
                      <SelectTrigger className="w-44 h-10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Última atualização">Última atualização</SelectItem>
                        <SelectItem value="Deadline">Deadline</SelectItem>
                        <SelectItem value="A-Z">A-Z</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex flex-col">
                    <label className="text-xs font-medium text-muted-foreground mb-2">Buscar no título</label>
                    <div className="relative">
                      <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                      <Input
                        placeholder="Digite para buscar..."
                        value={projectSearch}
                        onChange={(e) => setProjectSearch(e.target.value)}
                        className="pr-10 w-52 h-10"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main Cards Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Propostas Geradas */}
          <Card className="rounded-2xl border border-border bg-card shadow-card">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold text-foreground">Propostas Geradas</CardTitle>
              <p className="text-sm text-muted-foreground">Atualizado 2 horas atrás</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="text-center">
                  <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-2xl font-bold text-primary">{mockData.stats.total}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Total de Propostas</p>
                </div>
                <div className="text-center">
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-2xl font-bold text-green-600">{mockData.stats.aprovados}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Aprovados</p>
                </div>
                <div className="text-center">
                  <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-2xl font-bold text-yellow-600">{mockData.stats.aguardando}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Aguardando aprovação</p>
                </div>
                <div className="text-center">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-2xl font-bold text-gray-600">{mockData.stats.incompletas}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Incompletas</p>
                </div>
              </div>
              <Button 
                onClick={() => navigate('/propostas')}
                className="w-full bg-pink-600 hover:bg-pink-700 text-white"
              >
                Acesse a lista de propostas
                <ArrowRight className="w-4 h-4 ml-2" />
              </Button>
            </CardContent>
          </Card>

          {/* Deadlines */}
          <Card className="rounded-2xl border border-border bg-card shadow-card">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold text-foreground">Deadlines</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {mockData.deadlines.map((item, index) => (
                <div key={index} className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">{item.nome}</span>
                    <span className="text-sm text-muted-foreground">{item.pct}%</span>
                  </div>
                  <Progress value={item.pct} className="h-2" />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Acompanhamento de utilização de agentes */}
          <Card className="rounded-2xl border border-border bg-card shadow-card">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold text-foreground">Acompanhamento de utilização de agentes</CardTitle>
              <p className="text-sm text-muted-foreground">Atualizado 2 horas atrás</p>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mockData.agentes}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      dataKey="categoria" 
                      fontSize={10}
                      angle={-45}
                      textAnchor="end"
                      height={60}
                    />
                    <YAxis fontSize={12} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="setembro" fill="#8884d8" name="Setembro" />
                    <Bar dataKey="outubro" fill="#82ca9d" name="Outubro" />
                    <Bar dataKey="novembro" fill="#ffc658" name="Novembro" />
                    <Bar dataKey="dezembro" fill="#ff7300" name="Dezembro" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Informações Rápidas */}
        <div className="mb-8">
          <h2 className="text-xl font-semibold text-foreground mb-6">Informações Rápidas</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="rounded-2xl border border-border bg-card shadow-card">
              <CardContent className="p-6 text-center">
                <Briefcase className="w-8 h-8 text-primary mx-auto mb-2" />
                <div className="text-2xl font-bold text-foreground">{mockData.quick.projetosAtivos}</div>
                <p className="text-sm text-muted-foreground">Projetos Ativos</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border border-border bg-card shadow-card">
              <CardContent className="p-6 text-center">
                <FileText className="w-8 h-8 text-primary mx-auto mb-2" />
                <div className="text-2xl font-bold text-foreground">{mockData.quick.propostasCriadas}</div>
                <p className="text-sm text-muted-foreground">Propostas Criadas</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border border-border bg-card shadow-card">
              <CardContent className="p-6 text-center">
                <Folder className="w-8 h-8 text-primary mx-auto mb-2" />
                <div className="text-2xl font-bold text-foreground">{mockData.quick.documentos}</div>
                <p className="text-sm text-muted-foreground">Documentos</p>
              </CardContent>
            </Card>
            <Card className="rounded-2xl border border-border bg-card shadow-card">
              <CardContent className="p-6 text-center">
                <Users className="w-8 h-8 text-primary mx-auto mb-2" />
                <div className="text-2xl font-bold text-foreground">{mockData.quick.usuarios}</div>
                <p className="text-sm text-muted-foreground">Usuários</p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Acesso Rápido */}
        <div>
          <h2 className="text-xl font-semibold text-foreground mb-6">Acesso Rápido</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {actionCards.map((card, index) => (
              <Card 
                key={index} 
                className="rounded-2xl border border-border bg-card shadow-card hover:shadow-card-hover transition-shadow cursor-pointer group"
                onClick={() => navigate(card.route)}
              >
                <CardContent className="p-6 text-center">
                  <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4 group-hover:bg-primary/20 transition-colors">
                    <div className="text-primary">
                      {card.icon}
                    </div>
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">{card.title}</h3>
                  <p className="text-sm text-muted-foreground">{card.description}</p>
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