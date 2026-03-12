import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { useSecureAuth } from "@/hooks/useSecureAuth";
import { useUserProfile } from "@/hooks/useUserProfile";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Loader2, Upload, Clock, LogOut } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";
import { Link, useNavigate } from "react-router-dom";
import { entityApi } from "@/lib/secureClient";

interface ProfileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTab?: string;
}

export function ProfileModal({ open, onOpenChange, defaultTab = "profile" }: ProfileModalProps) {
  const { userId, userProfile, signOut } = useSecureAuth();
  const { profile } = useUserProfile();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const handleSignOut = async () => {
    await signOut();
    onOpenChange(false);
    navigate("/auth");
  };
  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    if (open) {
      setActiveTab(defaultTab);
    }
  }, [open, defaultTab]);

  const [displayName, setDisplayName] = useState("");
  const [cargo, setCargo] = useState("");
  const [bio, setBio] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [uploading, setUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Normalize profiles-api payload across legacy and current response shapes
  const normalizeProfileResponse = (payload: any) => {
    if (!payload || typeof payload !== 'object') return null;
    if ('id' in payload) return payload;
    if ('data' in payload && payload.data && typeof payload.data === 'object') return payload.data;
    return null;
  };

  // Fetch full profile data (including bio) via keyless API
  const { data: fullProfile } = useQuery({
    queryKey: ['full-profile', userId],
    queryFn: async () => {
      if (!userId) return null;
      const { data, error } = await entityApi.call('profiles-api', 'ler', { id: userId });
      if (error) return null;
      return normalizeProfileResponse(data);
    },
    // Keep profile warm in cache so modal opens with fields already populated
    enabled: !!userId,
  });

  // Keep initial values in sync until user starts typing
  const [hasUserEditedFields, setHasUserEditedFields] = useState(false);

  useEffect(() => {
    if (!open) {
      setPhotoUrl(null);
      setSelectedFile(null);
      setHasUserEditedFields(false);
      return;
    }

    if (hasUserEditedFields) return;

    const source = fullProfile || profile;
    if (source) {
      setDisplayName(source.display_name || userProfile?.displayName || "");
      setCargo(source.cargo || "");
      setBio(fullProfile?.bio || source.bio || (userProfile as any).bio || "");
      return;
    }

    // Fallback to auth payload when profile query is still unavailable
    if (userProfile) {
      setDisplayName(userProfile.displayName || "");
      setCargo((userProfile as any).cargo || "");
      setBio((userProfile as any).bio || "");
    }
  }, [open, fullProfile, profile, userProfile, hasUserEditedFields]);

  const profilePhoto = fullProfile?.foto_perfil || profile?.foto_perfil || null;

  // Fetch user projects
  const { data: projects } = useQuery({
    queryKey: ['user-projects', userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from('projects')
        .select('id, nome, status, created_at, tipo_projeto')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data || [];
    },
    enabled: !!userId && open,
  });

  const handleImageSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Please select a valid image');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be at most 5MB');
      return;
    }

    setSelectedFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setPhotoUrl(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async () => {
    if (!userId) return;
    
    setSavingProfile(true);
    try {
      let newPhotoUrl = profilePhoto;

      // Upload new photo if selected
      if (selectedFile) {
        const fileExt = selectedFile.name.split('.').pop();
        const filePath = `${userId}/profile.${fileExt}`;

        // Delete old photo if exists
        if (profilePhoto) {
          const oldPath = profilePhoto.split('/').slice(-2).join('/');
          await supabase.storage.from('profile-pictures').remove([oldPath]);
        }

        const { error: uploadError } = await supabase.storage
          .from('profile-pictures')
          .upload(filePath, selectedFile, { upsert: true });

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = supabase.storage
          .from('profile-pictures')
          .getPublicUrl(filePath);

        newPhotoUrl = publicUrl;
      }

      // Update profile via keyless architecture (profiles-api)
      const { data: updateResponse, error } = await entityApi.call('profiles-api', 'atualizar', {
        id: userId,
        displayName: displayName,
        fotoPerfil: newPhotoUrl,
        cargo: cargo,
        bio: bio,
      });

      if (error) throw new Error(error.message || 'Error updating profile');

      const updatedProfile = normalizeProfileResponse(updateResponse);
      if (updatedProfile) {
        queryClient.setQueryData(['full-profile', userId], updatedProfile);
        setDisplayName(updatedProfile.display_name || "");
        setCargo(updatedProfile.cargo || "");
        setBio(updatedProfile.bio || "");
      }

      toast.success('Profile updated successfully');
      setSelectedFile(null);
      setHasUserEditedFields(false);
      
      // Invalidate related caches
      queryClient.invalidateQueries({ queryKey: ['full-profile', userId] });
      queryClient.invalidateQueries({ queryKey: ['user-profile', userId] });
      queryClient.invalidateQueries({ queryKey: ['secure-auth'] });
    } catch (error: any) {
      console.error('Error updating profile:', error);
      toast.error(error.message || 'Error updating profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }

    if (newPassword.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword
      });

      if (error) throw error;

      toast.success('Password changed successfully');
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error: any) {
      console.error('Error changing password:', error);
      toast.error(error.message || 'Error changing password');
    } finally {
      setChangingPassword(false);
    }
  };

  const getInitials = () => {
    if (profile?.display_name) {
      return profile.display_name
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);
    }
    return userProfile?.email?.slice(0, 2).toUpperCase() || 'U';
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Profile</DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="profile">Profile</TabsTrigger>
            <TabsTrigger value="projects">My Projects</TabsTrigger>
            <TabsTrigger value="auth">Authentication</TabsTrigger>
          </TabsList>

          <TabsContent value="profile" className="space-y-6">
            <div className="flex flex-col items-center gap-4 p-6 bg-muted/30 rounded-lg">
              <div className="relative">
                <Avatar className="h-32 w-32">
                  <AvatarImage src={photoUrl || profilePhoto || undefined} />
                  <AvatarFallback className="text-2xl">{getInitials()}</AvatarFallback>
                </Avatar>
                <label htmlFor="photo-upload" className="absolute bottom-0 right-0 cursor-pointer">
                  <div className="bg-primary text-primary-foreground p-2 rounded-full hover:bg-primary/90 transition-colors">
                    <Upload className="h-4 w-4" />
                  </div>
                  <input
                    id="photo-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageSelect}
                  />
                </label>
              </div>

              <div className="text-center">
                <h3 className="font-semibold text-lg">
                  {profile?.display_name || userProfile?.email?.split('@')[0] || 'Full Name'}
                </h3>
                <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
                  <Clock className="h-4 w-4" />
                  <span>Last seen 14 minutes ago</span>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="display-name">Full Name</Label>
                <Input
                  id="display-name"
                  value={displayName}
                  onChange={(e) => {
                    setHasUserEditedFields(true);
                    setDisplayName(e.target.value);
                  }}
                  placeholder="Enter your full name"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  value={userProfile?.email || ''}
                  disabled
                  className="bg-muted"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cargo">Position</Label>
                <Input
                  id="cargo"
                  value={cargo}
                  onChange={(e) => {
                    setHasUserEditedFields(true);
                    setCargo(e.target.value);
                  }}
                  placeholder="Enter your position"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="bio">Biography</Label>
                <Textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => {
                    setHasUserEditedFields(true);
                    setBio(e.target.value);
                  }}
                  placeholder="Tell us about yourself"
                  className="min-h-[100px]"
                />
              </div>

              <Button 
                onClick={handleSaveProfile} 
                disabled={savingProfile}
                className="w-full"
              >
                {savingProfile ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="projects" className="space-y-4">
            <div>
              <h3 className="font-semibold text-lg mb-2">Projects</h3>
              <div className="space-y-1 text-sm text-muted-foreground">
                <p>Completed projects: {projects?.length || 0}</p>
                <p>Projects in progress: {projects?.filter(p => p.status === 'in_progress').length || 0}</p>
              </div>
            </div>

            <div className="border rounded-lg">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Title</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {projects?.map((project) => (
                    <TableRow key={project.id}>
                      <TableCell className="font-medium">{project.nome || 'Project X'}</TableCell>
                      <TableCell>{project.tipo_projeto || 'Strategy'}</TableCell>
                      <TableCell>
                        <Badge variant={project.status === 'completed' ? 'default' : 'secondary'}>
                          {project.status === 'completed' ? 'Completed' : 'In Progress'}
                        </Badge>
                      </TableCell>
                      <TableCell>{format(new Date(project.created_at), 'dd/MM/yyyy')}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" asChild>
                          <Link to={`/projects/${project.id}`}>Access</Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="auth" className="space-y-6">
            <div className="space-y-4">
              <div>
                <h3 className="font-semibold text-lg mb-4">Change Password</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Enter your new password to change your access credentials.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="current-password">Current Password</Label>
                <Input
                  id="current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="new-password">New Password</Label>
                <Input
                  id="new-password"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter your new password"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">Confirm New Password</Label>
                <Input
                  id="confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm your new password"
                />
              </div>

              <Button 
                onClick={handleChangePassword} 
                disabled={changingPassword || !newPassword || !confirmPassword}
                className="w-full"
              >
                {changingPassword ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Changing...
                  </>
                ) : (
                  'Change Password'
                )}
              </Button>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="border-t pt-4 mt-4">
          <Button 
            variant="outline" 
            onClick={handleSignOut}
            className="w-full text-destructive hover:text-destructive hover:bg-destructive/10"
          >
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}