import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, Filter, Plus, Calendar, Eye, FileText, Share2, Mail, Clock, ChevronRight } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import Header from "@/components/Header";
import ActionCard from "@/components/ActionCard";

const recentActivities = [
  { 
    id: 1, 
    title: "Planning de Marketing - Cliente ABC", 
    type: "planning", 
    date: "2 horas atrás",
    status: "completed"
  },
  { 
    id: 2, 
    title: "Post para Instagram - Produto XYZ", 
    type: "social", 
    date: "1 dia atrás",
    status: "in_progress"
  },
  { 
    id: 3, 
    title: "Newsletter Semanal", 
    type: "newsletter", 
    date: "3 dias atrás",
    status: "completed"
  },
];

const documentsData = [
  {
    id: 1,
    title: "Estratégia de Marketing Digital Q1",
    type: "Planning",
    client: "Empresa ABC",
    date: "15/01/2025",
    status: "Finalizado",
    actions: ["view", "download", "share"]
  },
  {
    id: 2,
    title: "Campanha Redes Sociais - Janeiro",
    type: "Social Media",
    client: "Startup XYZ",
    date: "12/01/2025",
    status: "Em progresso",
    actions: ["view", "edit", "share"]
  },
  {
    id: 3,
    title: "Newsletter - Novidades do Produto",
    type: "Newsletter",
    client: "Tech Corp",
    date: "10/01/2025",
    status: "Finalizado",
    actions: ["view", "download", "share"]
  },
];

export default function MarketingDashboard() {
  const [searchTerm, setSearchTerm] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const navigate = useNavigate();

  const handleCreateDocument = (type: string) => {
    navigate(`/planning?type=${type}`);
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "Finalizado":
      case "completed":
        return <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Finalizado</Badge>;
      case "Em progresso":
      case "in_progress":
        return <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">Em progresso</Badge>;
      default:
        return <Badge className="bg-muted text-muted-foreground">Desconhecido</Badge>;
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case "planning":
        return <FileText className="w-4 h-4" />;
      case "social":
      case "social media":
        return <Share2 className="w-4 h-4" />;
      case "newsletter":
        return <Mail className="w-4 h-4" />;
      default:
        return <FileText className="w-4 h-4" />;
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Header />
      
      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Header Section */}
        <div className="text-center space-y-4">
          <h1 className="whitespace-nowrap leading-tight tracking-tight text-[#110039] text-[clamp(20px,4.5vw,52px)] sm:text-[clamp(24px,4.5vw,56px)] font-bold mb-6">
            Marketing Dashboard
          </h1>
          <p className="text-xl text-muted-foreground max-w-3xl mx-auto text-center leading-relaxed">
            Gerencie suas campanhas, estratégias e conteúdos de marketing em um só lugar
          </p>
        </div>

        {/* Search and Filters Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Search className="w-5 h-5" />
              Encontre seu documento
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="md:col-span-2">
                <Input
                  placeholder="Buscar por título, cliente ou descrição..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full"
                />
              </div>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger>
                  <SelectValue placeholder="Filtrar por tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os tipos</SelectItem>
                  <SelectItem value="planning">Planning</SelectItem>
                  <SelectItem value="social">Social Media</SelectItem>
                  <SelectItem value="newsletter">Newsletter</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Filtrar por status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os status</SelectItem>
                  <SelectItem value="completed">Finalizado</SelectItem>
                  <SelectItem value="in_progress">Em progresso</SelectItem>
                  <SelectItem value="draft">Rascunho</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Create New Document Section */}
        <div>
          <h2 className="text-2xl font-semibold mb-6 text-foreground">Crie um novo documento</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <ActionCard
              icon={<FileText className="w-8 h-8" />}
              title="Planning de Marketing"
              description="Crie estratégias completas de marketing com briefing detalhado e análise de mercado"
              buttonText="Criar Planning"
              onClick={() => handleCreateDocument("planning")}
            />
            <ActionCard
              icon={<Share2 className="w-8 h-8" />}
              title="Social Media"
              description="Desenvolva conteúdo para redes sociais com posts, stories e campanhas engajantes"
              buttonText="Criar Conteúdo"
              onClick={() => handleCreateDocument("social")}
            />
            <ActionCard
              icon={<Mail className="w-8 h-8" />}
              title="Newsletter"
              description="Produza newsletters profissionais com design atrativo e conteúdo relevante"
              buttonText="Criar Newsletter"
              onClick={() => handleCreateDocument("newsletter")}
            />
          </div>
        </div>

        {/* Recent Activities */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="w-5 h-5" />
              Últimas atividades
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {recentActivities.map((activity) => (
                <div key={activity.id} className="flex items-center justify-between py-3 border-b border-border last:border-b-0">
                  <div className="flex items-center gap-3">
                    {getTypeIcon(activity.type)}
                    <div>
                      <p className="font-medium text-foreground">{activity.title}</p>
                      <p className="text-sm text-muted-foreground">{activity.date}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusBadge(activity.status)}
                    <Button variant="ghost" size="sm">
                      <ChevronRight className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Documents List */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              Lista de documentos realizados
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Título</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Tipo</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Cliente</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Data</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Status</th>
                    <th className="text-left py-3 px-4 font-medium text-muted-foreground">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {documentsData.map((doc) => (
                    <tr key={doc.id} className="border-b border-border hover:bg-muted/50">
                      <td className="py-3 px-4 font-medium text-foreground">{doc.title}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {getTypeIcon(doc.type)}
                          <span className="text-muted-foreground">{doc.type}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">{doc.client}</td>
                      <td className="py-3 px-4 text-muted-foreground">{doc.date}</td>
                      <td className="py-3 px-4">{getStatusBadge(doc.status)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="sm">
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm">
                            <Share2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}