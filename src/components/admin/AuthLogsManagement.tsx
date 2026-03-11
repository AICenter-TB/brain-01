import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useAuthLogs, AuthLogsFilters } from '@/hooks/useAuthLogs';
import { LogIn, LogOut, Calendar as CalendarIcon, Search, RefreshCw, Filter, X, FileText, Eye, Shield, UserPlus, UserMinus } from 'lucide-react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
export function AuthLogsManagement() {
  const [filters, setFilters] = useState<AuthLogsFilters>({
    email: '',
    eventType: 'all',
    startDate: undefined,
    endDate: undefined,
  });

  const [appliedFilters, setAppliedFilters] = useState<AuthLogsFilters>({});
  
  const { data: logs, isLoading, error, refetch, isRefetching } = useAuthLogs(appliedFilters);

  const handleApplyFilters = () => {
    setAppliedFilters({
      ...filters,
      email: filters.email?.trim() || undefined,
    });
  };

  const handleClearFilters = () => {
    setFilters({
      email: '',
      eventType: 'all',
      startDate: undefined,
      endDate: undefined,
    });
    setAppliedFilters({});
  };

  const formatDate = (dateString: string) => {
    return format(new Date(dateString), 'dd/MM/yyyy HH:mm:ss');
  };

  const hasActiveFilters = appliedFilters.email || 
    (appliedFilters.eventType && appliedFilters.eventType !== 'all') || 
    appliedFilters.startDate || 
    appliedFilters.endDate;

  const getEventBadge = (eventType: string) => {
    switch (eventType) {
      case 'login':
        return (
          <Badge variant="default" className="flex items-center gap-1 w-fit">
            <LogIn className="h-3 w-3" />
            Login
          </Badge>
        );
      case 'logout':
        return (
          <Badge variant="secondary" className="flex items-center gap-1 w-fit">
            <LogOut className="h-3 w-3" />
            Logout
          </Badge>
        );
      case 'document_generated':
        return (
          <Badge variant="outline" className="flex items-center gap-1 w-fit border-primary/50 text-primary">
            <FileText className="h-3 w-3" />
            Document
          </Badge>
        );
      case 'page_access':
        return (
          <Badge variant="outline" className="flex items-center gap-1 w-fit border-accent text-accent-foreground">
            <Eye className="h-3 w-3" />
            Access
          </Badge>
        );
      case 'permission_changed':
        return (
          <Badge className="flex items-center gap-1 w-fit bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/30" variant="outline">
            <Shield className="h-3 w-3" />
            Permission
          </Badge>
        );
      case 'user_created':
        return (
          <Badge className="flex items-center gap-1 w-fit bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30" variant="outline">
            <UserPlus className="h-3 w-3" />
            User Created
          </Badge>
        );
      case 'user_deleted':
        return (
          <Badge className="flex items-center gap-1 w-fit bg-destructive/20 text-destructive border-destructive/30" variant="outline">
            <UserMinus className="h-3 w-3" />
            User Deleted
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="flex items-center gap-1 w-fit">
            {eventType}
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Activity Logs</h1>
        <p className="text-muted-foreground">Track login, logout, and document generation events</p>
      </div>

      {/* Filters Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Filter className="h-5 w-5" />
            Filters
          </CardTitle>
          <CardDescription>Filter logs by email, event type, or date range</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
            {/* Email Filter */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Email</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search by email..."
                  value={filters.email || ''}
                  onChange={(e) => setFilters({ ...filters, email: e.target.value })}
                  className="pl-9"
                />
              </div>
            </div>

            {/* Event Type Filter */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Event Type</label>
              <Select
                value={filters.eventType || 'all'}
                onValueChange={(value) => setFilters({ ...filters, eventType: value as AuthLogsFilters['eventType'] })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All events" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Events</SelectItem>
                  <SelectItem value="login">Login Only</SelectItem>
                  <SelectItem value="logout">Logout Only</SelectItem>
                  <SelectItem value="page_access">Page Access Only</SelectItem>
                  <SelectItem value="document_generated">Documents Only</SelectItem>
                  <SelectItem value="permission_changed">Permission Changes</SelectItem>
                  <SelectItem value="user_created">User Created</SelectItem>
                  <SelectItem value="user_deleted">User Deleted</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Start Date Filter */}
            <div className="space-y-2">
              <label className="text-sm font-medium">Start Date</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !filters.startDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {filters.startDate ? format(filters.startDate, 'dd/MM/yyyy') : 'Select date'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={filters.startDate}
                    onSelect={(date) => setFilters({ ...filters, startDate: date })}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* End Date Filter */}
            <div className="space-y-2">
              <label className="text-sm font-medium">End Date</label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !filters.endDate && "text-muted-foreground"
                    )}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {filters.endDate ? format(filters.endDate, 'dd/MM/yyyy') : 'Select date'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={filters.endDate}
                    onSelect={(date) => setFilters({ ...filters, endDate: date })}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Filter Actions */}
            <div className="flex items-end gap-2">
              <Button onClick={handleApplyFilters} className="flex-1">
                <Search className="mr-2 h-4 w-4" />
                Apply
              </Button>
              {hasActiveFilters && (
                <Button variant="outline" size="icon" onClick={handleClearFilters}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Logs Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Event Log</CardTitle>
            <CardDescription>
              {logs?.length || 0} records found
              {hasActiveFilters && ' (filtered)'}
            </CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isRefetching}
          >
            <RefreshCw className={cn("mr-2 h-4 w-4", isRefetching && "animate-spin")} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent>
          {error && (
            <div className="mb-4 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {(error as any)?.message || 'Failed to load authentication logs.'}
            </div>
          )}
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Date & Time</TableHead>
                  <TableHead className="hidden lg:table-cell">User Agent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Loading logs...
                      </div>
                    </TableCell>
                  </TableRow>
                ) : logs?.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      No authentication logs found
                    </TableCell>
                  </TableRow>
                ) : (
                  logs?.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell>{getEventBadge(log.event_type)}</TableCell>
                      <TableCell className="font-medium">{log.email}</TableCell>
                      <TableCell>{formatDate(log.created_at)}</TableCell>
                      <TableCell className="hidden lg:table-cell max-w-xs truncate text-muted-foreground text-sm">
                        {log.user_agent || '-'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
