import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, FileText, Users, Calendar, TrendingUp, Plus, Brain, Briefcase, Shield, Bot, Database, Settings } from "lucide-react";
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
  const [activeTab, setActiveTab] = useState("dashboard");
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="text-center space-y-4">
          <h1 className="whitespace-nowrap leading-tight tracking-tight text-[#110039] text-[clamp(20px,4.5vw,52px)] sm:text-[clamp(24px,4.5vw,56px)] font-bold mb-6">
            Bem-vindo ao Dashboard BackOffice
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto text-center leading-relaxed">
            Centralize e gerencie todos os aspectos dos seus projetos de IA com eficiência e precisão
          </p>
          
          {/* Segmented Control */}
          <div className="flex justify-center">
            <div 
              className="mx-auto mt-6 w-full max-w-4xl rounded-xl border border-[#D7E6FF] bg-[#EAF3FF] p-2 shadow-sm grid grid-cols-4 gap-3"
              role="tablist"
            >
              {["dashboard", "agentes", "ferramentas", "configuracoes"].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  role="tab"
                  aria-selected={activeTab === tab}
                  className={`w-full h-10 md:h-11 rounded-md bg-white text-sm font-medium text-slate-800 border border-slate-200 shadow-sm grid place-items-center transition hover:shadow focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
                    activeTab === tab ? "ring-2 ring-indigo-500" : ""
                  }`}
                >
                  {tab === "dashboard" ? "Dashboard" : tab === "agentes" ? "Agentes IA" : tab === "ferramentas" ? "Ferramentas" : "Configurações"}
                </button>
              ))}
            </div>
          </div>
        </div>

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
        <div className="mt-6">
          <h2 className="text-2xl font-semibold mb-6">Informações Rápidas</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: "Projetos Ativos", value: "8", icon: Bot, iconBg: "bg-rose-100", iconColor: "text-rose-700" },
              { title: "Propostas Criadas", value: "24", icon: FileText, iconBg: "bg-violet-100", iconColor: "text-violet-700" },
              { title: "Documentos", value: "156", icon: Database, iconBg: "bg-indigo-100", iconColor: "text-indigo-700" },
              { title: "Usuários", value: "12", icon: Users, iconBg: "bg-fuchsia-100", iconColor: "text-fuchsia-700" },
            ].map((item, index) => (
              <div 
                key={index}
                className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 flex flex-col items-center justify-center gap-3 min-h-[160px] text-center transition hover:shadow-md hover:border-indigo-200"
              >
                <div className={`h-10 w-10 rounded-xl grid place-items-center ${item.iconBg} ${item.iconColor}`}>
                  <item.icon className="h-5 w-5" />
                </div>
                <p className="text-2xl font-semibold text-slate-900">{item.value}</p>
                <p className="text-sm text-slate-500">{item.title}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Access Section */}
        <div className="mt-6">
          <h2 className="text-2xl font-semibold mb-6">Acesso Rápido</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { 
                title: "Nova Proposta", 
                description: "Criar proposta colaborativa", 
                icon: Bot, 
                iconBg: "bg-rose-100", 
                iconColor: "text-rose-700",
                route: "/propostas/nova"
              },
              { 
                title: "Gestão de conhecimento", 
                description: "Organizar informações", 
                icon: Database, 
                iconBg: "bg-violet-100", 
                iconColor: "text-violet-700",
                route: "/conhecimento"
              },
              { 
                title: "Marketing Digital", 
                description: "Estratégias de marketing", 
                icon: TrendingUp, 
                iconBg: "bg-purple-100", 
                iconColor: "text-purple-700",
                route: "/marketing"
              },
              { 
                title: "Painel Administrativo", 
                description: "Ajustes do sistema", 
                icon: Settings, 
                iconBg: "bg-slate-900", 
                iconColor: "text-white",
                route: "/admin"
              },
            ].map((item, index) => (
              <div 
                key={index}
                role="button"
                aria-label={item.title}
                tabIndex={0}
                onClick={() => navigate(item.route)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(item.route);
                  }
                }}
                className="rounded-2xl bg-white border border-slate-200 shadow-sm p-6 flex flex-col items-center justify-center gap-3 min-h-[160px] text-center cursor-pointer group transition hover:shadow-md hover:border-indigo-200 group-hover:-translate-y-0.5 group-hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <div className={`h-10 w-10 rounded-xl grid place-items-center ${item.iconBg} ${item.iconColor}`}>
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-500">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}