import { useState, useEffect, useRef } from 'react';
import api, { extractErrorMessage, getErrorStatus } from '../../helper/api';
import useAuth from '../../context/useAuth';

// Mui
import Container from '@mui/material/Container';
import Button from '@mui/material/Button';
import AddCircleOutlineOutlinedIcon from '@mui/icons-material/AddCircleOutlineOutlined';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Box from '@mui/material/Box';
import Alert from '@mui/material/Alert';
import RefreshIcon from '@mui/icons-material/Refresh';

// Eigene
import Category from '../../components/Forum/Category';
import AddCategory from '../../components/Forum/AddCategory';
import ForumFormDialog from '../../components/Forum/ForumFormDialog';
import CategorySkeleton from '../../components/Forum/CategorySkeleton';
import ForumSearchField from '../../components/Forum/ForumSearchField';
import type { ForumCategory, ForumTopic } from '../../types';

// Stable empty list, so categories without topics do not get a new prop on every render.
const NO_TOPICS: ForumTopic[] = [];

const Forum = () => {
    const { auth, ready } = useAuth();
    const [categories, setCategories] = useState<ForumCategory[]>([]);
    // Topics of all visible categories, grouped by category id (null: load per category)
    const [topicsByCategory, setTopicsByCategory] = useState<Record<number, ForumTopic[]> | null>(null);
    // Starts as loading: the first load waits for the session check.
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [errorStatus, setErrorStatus] = useState<number | null>(null);
    const [addOpen, setAddOpen] = useState(false);
    const [reloadCount, setReloadCount] = useState(0);
    // Only the latest load may update the list (a login change can overtake a running load).
    const requestGeneration = useRef(0);
    // Bumped by every completed load: the categories mount anew and take the preloaded topics.
    const [dataVersion, setDataVersion] = useState(0);
    const [editingCategory, setEditingCategory] = useState<ForumCategory | null>(null);

    // Get all categories once the session is known, and again whenever the viewer
    // changes, since visibility depends on the role.
    useEffect(() => {
        if (!ready) return;
        const generation = ++requestGeneration.current;
        setLoading(true);
        setError(null);
        setErrorStatus(null);
        Promise.all([
            api.get<ForumCategory[]>("/forum/category"),
            // One request for all topics instead of one per category; on failure each
            // category falls back to loading its own topics.
            api.get<ForumTopic[]>("/forum/topic", { params: { size: 200 } }).catch(() => null),
        ])
        .then(([response, topicsResponse]) => {
            if (generation !== requestGeneration.current) return;
            // Topic lists are paged; if the forum has more topics than one page, each category loads its own.
            const complete = topicsResponse
                && Number(topicsResponse.headers?.["x-total-count"] ?? 0) <= (topicsResponse.data?.length ?? 0);
            if (complete) {
                const grouped: Record<number, ForumTopic[]> = {};
                for (const topic of topicsResponse.data ?? []) {
                    (grouped[topic.categoryId ?? -1] ??= []).push(topic);
                }
                setTopicsByCategory(grouped);
            } else {
                setTopicsByCategory(null);
            }
            setCategories(response.data);
            setDataVersion(v => v + 1);
            setLoading(false);
        })
        .catch(err => {
            if (generation !== requestGeneration.current) return;
            console.error(err);
            setError(extractErrorMessage(err));
            setErrorStatus(getErrorStatus(err) || 0);
            setLoading(false);
        });
    }, [ready, reloadCount, auth.userId, auth.roles]);

    const reload = () => setReloadCount(c => c + 1);

    const handleDelete = (deletedCategory: ForumCategory) => {
        setCategories(prev => prev.filter(category => category.id !== deletedCategory.id));
    };

    const handleCategoryUpdate = (updatedCategory: ForumCategory) => {
        setCategories(prev => prev.map(c => c.id === updatedCategory.id ? updatedCategory : c));
    };

    // The order moderators chose ("Reihenfolge" in the category form).
    const sortedCategories = [...categories].sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);

    const closeForm = () => { setAddOpen(false); setEditingCategory(null); };

    return (
        <Container maxWidth="xl" sx={{ mt: 4, mb: 4, px: { xs: 1, md: 3 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, gap: 2, flexWrap: 'wrap' }}>
                <Typography variant="h4" component="h1" sx={{ fontWeight: 'bold', color: 'primary.main' }}>
                    Forum
                </Typography>
                <Box sx={{ flex: '1 1 240px', maxWidth: 420, ml: { md: 'auto' } }}>
                    <ForumSearchField />
                </Box>
                {auth.isAuthenticated && (auth.roles !== 'Besucher' || auth.canCreateCategory) && (
                    <Button
                        variant="contained"
                        color="primary"
                        startIcon={<AddCircleOutlineOutlinedIcon />}
                        onClick={() => setAddOpen(true)}
                    >
                        Kategorie hinzufügen
                    </Button>
                )}
            </Box>

            <Stack spacing={2}>
                {error && (
                    <Alert
                        severity={errorStatus === 429 ? 'warning' : 'error'}
                        action={
                            <Button color="inherit" size="small" startIcon={<RefreshIcon />} onClick={reload}>
                                Erneut versuchen
                            </Button>
                        }
                        sx={{ mb: 2 }}
                    >
                        {errorStatus === 429
                            ? 'Zu viele Anfragen — bitte warte einen Moment.'
                            : `Fehler beim Laden der Kategorien: ${error}`}
                    </Alert>
                )}
                {!error && categories.length ? (
                    sortedCategories.map(category => (
                        <Category
                            key={`${category.id}-${dataVersion}`}
                            vals={category}
                            topics={topicsByCategory ? (topicsByCategory[category.id] ?? NO_TOPICS) : undefined}
                            editCallback={setEditingCategory}
                            deleteCallback={handleDelete}
                            onCategoryUpdate={handleCategoryUpdate}
                        />
                    ))
                ) : !error && loading ? (
                    <CategorySkeleton />
                ) : !error ? (
                    <Box sx={{ textAlign: 'center', py: 8, bgcolor: 'background.paper', borderRadius: 2 }}>
                        <Typography color="text.secondary">Keine Kategorien vorhanden. Erstelle die erste!</Typography>
                    </Box>
                ) : null}
            </Stack>

            <ForumFormDialog open={addOpen || !!editingCategory} onClose={closeForm}>
                <AddCategory
                    categoryToEdit={editingCategory}
                    onAddCategory={reload}
                    callback={closeForm}
                    availableCategories={categories}
                />
            </ForumFormDialog>
        </Container>
    );
}

export default Forum;
