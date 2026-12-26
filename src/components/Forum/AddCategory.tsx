/**
 * This is the Modal to add a new Category
 */
import { useState, use, useMemo } from 'react';
import api, { describeError, extractErrorMessage, getErrorData, getErrorStatus } from '../../helper/api';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import * as yup from 'yup';

// Feedback
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Grid from '@mui/material/Grid';

// Category name
import TextField from '@mui/material/TextField';

// Button
import Button from '@mui/material/Button';
import { Container, Typography, Box } from '@mui/material';
import Autocomplete from '@mui/material/Autocomplete';
import { AlertsContext } from '../../components/utils/AlertsManager';
import useAuth from '../../context/useAuth';
import { hasRequiredRole } from '../../helper/converter';
import type { ForumCategory } from '../../types';

interface Choice {
    label: string;
    id: number;
}

const RANKS: Choice[] = ['Besucher', 'Frischling', 'Mitglied', 'Vorstand', 'Admin'].map((label, id) => ({ label, id }));
const rankChoice = (label: string | null | undefined) => RANKS.find(r => r.label === label) ?? null;

interface AddCategoryProps {
    /** Category to edit; without it a new category is created. */
    categoryToEdit?: ForumCategory | null;
    /** Existing categories, offered as positions. */
    availableCategories?: ForumCategory[];
    /** Closes the dialog. */
    callback: () => void;
    /** Called after the category was saved. */
    onAddCategory: () => void;
}

interface CategoryFormValues {
    Name: string;
}

/** Content padding; the surrounding Dialog (see ForumFormDialog) provides size and scrolling. */
const style = {
    p: { xs: 2.5, sm: 4 },
};

const AddCategory = (props: AddCategoryProps) => {
    const [error, setError] = useState<string | null>(null);
    const alertsManagerRef = use(AlertsContext);
    const { auth } = useAuth();
    // Nobody can choose a role above their own; one that is already set stays selectable.
    const ranksWith = (current: string | null | undefined) =>
        RANKS.filter(r => r.label === current || hasRequiredRole(auth.roles, r.label));

    /**
     * Places in the order: the backend moves the category to this zero-based index of the list
     * without it. Each place is named by the category it goes before, so the choice is clear.
     */
    const positionChoices = useMemo<Choice[]>(() => {
        const others = [...(props.availableCategories || [])]
            .filter(c => c.id !== props.categoryToEdit?.id)
            .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.id - b.id);
        return [
            ...others.map((c, index) => ({ label: `${index + 1}. vor „${c.category}“`, id: index })),
            { label: `${others.length + 1}. ans Ende`, id: others.length },
        ];
    }, [props.availableCategories, props.categoryToEdit]);

    const choiceForPosition = (position: number | null | undefined) =>
        position == null ? null : positionChoices.find(c => c.id === Math.min(position, positionChoices.length - 1)) ?? null;

    // undefined: not touched, so the category keeps its place. The list may load after the form opened,
    // so the place to show is worked out on every render instead of being stored once.
    const [chosenPos, setChosenPos] = useState<Choice | null | undefined>(undefined);
    const selectedValuePos = chosenPos === undefined ? choiceForPosition(props.categoryToEdit?.position) : chosenPos;
    
    const [selectedValueVis, setSelectedValueVis] = useState<Choice>(() => rankChoice(props.categoryToEdit?.visibility) ?? RANKS[0]);

    // Who may create topics and posts; null: everyone who can read the category.
    const [selectedPostRole, setSelectedPostRole] = useState<Choice | null>(() =>
        rankChoice(props.categoryToEdit?.postRole));

    const validationSchema = yup.object({
        Name: yup
            .string()
            .required("Du musst dem Ding schon einen Namen geben")
            .min(4, "Name muss min. 4 Zeichen haben")
            .max(35, "Name darf max. 35 Zeichen haben"),
    });

    const { register, handleSubmit: handleFormSubmit, watch, formState: { errors, isSubmitting } } = useForm<CategoryFormValues>({
        resolver: yupResolver(validationSchema),
        defaultValues: {
            Name: props.categoryToEdit ? props.categoryToEdit.category : '',
        }
    });
    const categoryName = watch("Name") || "";

    async function saveCategoryToDB(vals: CategoryFormValues) {
        const isEdit = !!props.categoryToEdit;
        const url = '/forum/category';
        const data: { id?: number; category: string; position: number | null; visibility: string; postRole: string } = {
            category: vals.Name,
            // null: an edited category keeps its place, a new one goes last.
            position: chosenPos?.id ?? null,
            visibility: selectedValueVis.label,
            // Empty: everyone who can read the category may post.
            postRole: selectedPostRole ? selectedPostRole.label : '',
        };
        if (isEdit) {
            data.id = props.categoryToEdit!.id;
        }
        const method = isEdit ? 'post' : 'put';

        try {
            await api({
                method,
                url,
                data
            });

            setError(null);
            alertsManagerRef.current?.showAlert('success', isEdit ? 'Kategorie erfolgreich aktualisiert' : 'Kategorie: ' + vals.Name + ' Erfolgreich erstellt');

            props.callback();
            props.onAddCategory();
        } catch (error) {
            console.log(getErrorData(error));
            const status = getErrorStatus(error);
            if (status === undefined) {
                setError(describeError(error));
            } else if (status === 401) {
                setError("Nicht angemeldet!");
            } else if (status === 403) {
                setError(extractErrorMessage(error) || "Du bist für diese Aktion nicht berechtigt!");
            } else if (status === 429) {
                setError("Zu viele Anfragen — bitte warte einen Moment.");
            } else {
                setError(extractErrorMessage(error) || "Ein Fehler ist aufgetreten.");
            }
        }
    }

    const onSubmit = async (data: CategoryFormValues) => {
        await saveCategoryToDB(data);
    };

    return (
        <Container sx={style}>
            <Typography variant="h6" component="h2" sx={{ mb: 3, fontWeight: 'bold' }}>
                {props.categoryToEdit ? 'Kategorie editieren' : 'Neue Kategorie hinzufügen'}
            </Typography>
            <form onSubmit={handleFormSubmit(onSubmit)} className="Form">
                <TextField
                    variant="outlined"
                    label="Name der Kategorie"
                    error={!!errors.Name}
                    helperText={errors.Name ? `${errors.Name.message} (${categoryName.length}/35)` : `${categoryName.length}/35`}
                    // Editing starts with the name filled in; the label must move out of the way.
                    slotProps={{ htmlInput: { maxLength: 35 }, inputLabel: { shrink: categoryName.length > 0 ? true : undefined } }}
                    {...register("Name")}
                    sx={{ mb: 3, width: '100%' }}
                />
                
                {positionChoices.length > 1 ? (
                    <Autocomplete
                        options={positionChoices}
                        getOptionLabel={(option) => (option ? option.label : "")}
                        isOptionEqualToValue={(option, value) => option.id === value.id}
                        onChange={(_event, newValue) => setChosenPos(newValue)}
                        value={selectedValuePos}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                name="Position"
                                sx={{ mb: 3 }}
                                label="Reihenfolge"
                                variant="outlined"
                            />
                        )}
                    />
                ) : null}

                <Autocomplete
                    options={ranksWith(props.categoryToEdit?.visibility)}
                    disableClearable
                    getOptionLabel={(option) => option.label}
                    isOptionEqualToValue={(option, value) => option.label === value.label}
                    onChange={(_event, newValue) => setSelectedValueVis(newValue)}
                    value={selectedValueVis}
                    renderInput={(params) => (
                        <TextField
                            {...params}
                            name="Visibility"
                            sx={{ mb: 3 }}
                            label="Sichtbarkeit"
                            variant="outlined"
                        />
                    )}
                />

                <Autocomplete
                    options={ranksWith(props.categoryToEdit?.postRole)}
                    getOptionLabel={(option) => option.label}
                    isOptionEqualToValue={(option, value) => option.label === value.label}
                    onChange={(_event, newValue) => setSelectedPostRole(newValue)}
                    value={selectedPostRole || null}
                    renderInput={(params) => (
                        <TextField
                            {...params}
                            name="PostRole"
                            sx={{ mb: 3 }}
                            label="Wer darf Themen und Beiträge erstellen?"
                            placeholder="Alle, die die Kategorie sehen"
                            helperText="Leer lassen für alle mit Lesezugriff. Antworten dürfen alle, die die Kategorie sehen."
                            slotProps={{ ...params.slotProps, inputLabel: { ...params.slotProps?.inputLabel, shrink: true } }}
                            variant="outlined"
                        />
                    )}
                />

                <Grid container sx={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Button variant="outlined" onClick={props.callback} color="error" sx={{ marginTop: 2 }}>
                        Abbrechen
                    </Button>
                    <Button variant="outlined" disabled={isSubmitting} type="submit" sx={{ marginTop: 2 }}>
                        {props.categoryToEdit ? 'Speichern' : 'Hinzufügen'}
                    </Button>
                </Grid>
            </form>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', mt: 2 }}>
                <Stack spacing={2}>
                    {error ? <Alert severity="error" style={{ whiteSpace: "pre-wrap" }}>{error}</Alert> : null}
                </Stack>
            </Box>
        </Container>
    );
};

export default AddCategory;
