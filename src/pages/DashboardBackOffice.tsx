import { useState } from "react";
import { Search, FileText, Users, Calendar, TrendingUp, Plus, Brain, Briefcase, Shield } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import Header from "@/components/Header";

const agentUsageData = [
  { name: "Jan", usage: 65 },
  { name: "Fev", usage: 78 },
  { name: "Mar", usage: 85 },
  { name: "Abr", usage: 92 },
  { name: "Mai", usage: 88 },
  { name: "Jun", usage: 95 },
];

const deadlinesData = [
  { project: "Projeto Alpha", progress: 75, days: 5 },
  { project: "Projeto Beta", progress: 45, days: 12 },
  { project: "Projeto Gamma", progress: 90, days: 2 },
  { project: "Projeto Delta", progress: 30, days: 18 },
];

const proposalsData = [
  { label: "Concluídas", value: 24, color: "bg-green-500" },
  { label: "Em Progresso", value: 8, color: "bg-blue-500" },
  { label: "Pendentes", value: 4, color: "bg-orange-500" },
];

export default function DashboardBackOffice() {
  const [activeTab, setActiveTab] = useState("agentes");

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="text-center space-y-4">
          <h1 className="whitespace-nowrap leading-tight tracking-tight text-[#110039] text-[clamp(20px,4.5vw,52px)] sm:text-[clamp(24px,4.5vw,56px)] font-bold mb-6">
            Bem-vindo ao Dashboard BackOffice
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl text-center leading-relaxed">
            Centralize e gerencie todos os aspectos dos seus projetos de IA com eficiência e precisão
          </p>
          
          {/* Segmented Control */}
          <div className="flex justify-center mt-6">
            <div className="bg-muted p-1 rounded-lg flex">
              {["agentes", "ferramentas", "configuracoes"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-6 py-2 rounded-md text-sm font-medium transition-colors ${
                    activeTab === tab
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab === "agentes" ? "Agentes de IA" : tab === "ferramentas" ? "Ferramentas" : "Configurações"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Find Project Card */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <FileText className="h-6 w-6 text-primary" />
              </div>
              <div>
                <CardTitle>Encontre um projeto</CardTitle>
                <p className="text-sm text-muted-foreground">Busque e filtre projetos facilmente</p>
              </div>
            </div>
            <Badge variant="secondary" className="text-xs">
              Atualizado 2 horas atrás
            </Badge>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Select>
                <SelectTrigger>
                  <SelectValue placeholder="Estágios" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os estágios</SelectItem>
                  <SelectItem value="interview-co-creator">Interview Co-Creator</SelectItem>
                  <SelectItem value="interview-analysis">Interview Analysis</SelectItem>
                  <SelectItem value="capabilities-mapping">Capabilities Mapping</SelectItem>
                  <SelectItem value="internal-strategic-challenges">Internal Strategic Challenges Mapping</SelectItem>
                  <SelectItem value="innovation-readiness">Innovation Readiness</SelectItem>
                  <SelectItem value="internal-diagnosis">Internal Diagnosis Overview</SelectItem>
                  <SelectItem value="benchmark">Benchmark</SelectItem>
                  <SelectItem value="market-research">Market Research</SelectItem>
                  <SelectItem value="trends">Trends</SelectItem>
                  <SelectItem value="ecosystem-mapping">Ecosystem Mapping</SelectItem>
                  <SelectItem value="ideation-session">Ideation Session</SelectItem>
                  <SelectItem value="innovation-horizons">Innovation Horizons</SelectItem>
                  <SelectItem value="business-model">Business Model</SelectItem>
                  <SelectItem value="maturity-level">Maturity Level</SelectItem>
                  <SelectItem value="ux-ui-assistant">UX/UI Assistant</SelectItem>
                </SelectContent>
              </Select>
              
              <Select>
                <SelectTrigger>
                  <SelectValue placeholder="Ordenar por" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Última Atualização</SelectItem>
                  <SelectItem value="data">Data</SelectItem>
                  <SelectItem value="nome">Nome</SelectItem>
                  <SelectItem value="progresso">Progresso</SelectItem>
                </SelectContent>
              </Select>
              
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input placeholder="Digite para buscar..." className="pl-10" />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main Cards Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Proposals Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                Propostas Geradas
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-4">
                {proposalsData.map((item, index) => (
                  <div key={index} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-3 h-3 rounded-full ${item.color}`} />
                      <span className="text-sm text-muted-foreground">{item.label}</span>
                    </div>
                    <span className="font-semibold">{item.value}</span>
                  </div>
                ))}
              </div>
              <Button className="w-full bg-pink-600 hover:bg-pink-700">
                <Plus className="h-4 w-4 mr-2" />
                Lista de propostas geradas
              </Button>
            </CardContent>
          </Card>

          {/* Deadlines Card */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-5 w-5" />
                Deadlines
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {deadlinesData.map((project, index) => (
                <div key={index} className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium">{project.project}</span>
                    <span className="text-xs text-muted-foreground">{project.days} dias</span>
                  </div>
                  <Progress value={project.progress} className="h-2" />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Agent Usage Chart */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" />
                Acompanhamento de agentes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={agentUsageData}>
                  <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                  <XAxis 
                    dataKey="name" 
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis hide />
                  <Tooltip 
                    contentStyle={{
                      backgroundColor: 'hsl(var(--background))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '6px',
                    }}
                  />
                  <Bar 
                    dataKey="usage" 
                    fill="hsl(var(--primary))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        {/* Quick Info Section */}
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold">Informações Rápidas</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: "Projetos Ativos", value: "8", icon: Briefcase, color: "text-blue-600" },
              { title: "Propostas Criadas", value: "24", icon: FileText, color: "text-green-600" },
              { title: "Documentos", value: "156", icon: FileText, color: "text-orange-600" },
              { title: "Usuários", value: "12", icon: Users, color: "text-purple-600" },
            ].map((item, index) => (
              <Card key={index}>
                <CardContent className="p-6 text-center">
                  <item.icon className={`h-8 w-8 mx-auto mb-2 ${item.color}`} />
                  <p className="text-2xl font-bold">{item.value}</p>
                  <p className="text-sm text-muted-foreground">{item.title}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>

        {/* Quick Access Section */}
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold">Acesso Rápido</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { title: "Nova Proposta", icon: Plus, color: "bg-red-600 hover:bg-red-700" },
              { title: "Gestão de conhecimento", icon: Brain, color: "bg-blue-600 hover:bg-blue-700" },
              { title: "Marketing Digital", icon: TrendingUp, color: "bg-purple-600 hover:bg-purple-700" },
              { title: "Painel Administrativo", icon: Shield, color: "bg-slate-600 hover:bg-slate-700" },
            ].map((item, index) => (
              <Card key={index} className="cursor-pointer hover:shadow-md transition-shadow">
                <CardContent className="p-6 text-center">
                  <Button className={`w-full h-24 flex-col gap-2 ${item.color}`}>
                    <item.icon className="h-6 w-6" />
                    <span className="text-sm font-medium">{item.title}</span>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}