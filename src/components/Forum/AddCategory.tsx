/**
 * This is the Modal to add a new Category
 */
import { useState, useEffect, use, useMemo, type Ref } from 'react';
import api, { extractErrorMessage, getErrorData, getErrorStatus } from '../../helper/api';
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
import { red } from '@mui/material/colors';
import { AlertsContext } from '../../components/utils/AlertsManager';
import type { ForumCategory } from '../../types';

interface Choice {
    label: string;
    id: number;
}

interface AddCategoryProps {
    ref?: Ref<HTMLDivElement>;
    /** Category to edit; without it a new category is created. */
    categoryToEdit?: ForumCategory | null;
    /** Existing categories, offered as positions. */
    aviableCategories?: ForumCategory[];
    /** Closes the dialog. */
    callback: () => void;
    /** Called after the category was saved. */
    onAddCategory: () => void;
}

interface CategoryFormValues {
    Name: string;
}

const style = {
    position: 'absolute',
    top: '10%',
    left: '50%',
    transform: 'translate(-50%, 0)',
    width: { xs: '90%', sm: 450, md: 500 },
    maxWidth: '95%',
    maxHeight: '85vh',
    overflowY: 'auto',
    bgcolor: 'background.paper',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    borderRadius: 2,
    boxShadow: 24,
    p: { xs: 2.5, sm: 4 },
    boxSizing: 'border-box',
};

const AddCategory = ({ ref, ...props }: AddCategoryProps) => {
    const [state, setState] = useState<{ resCode: number | null; resData: string | null }>({ resCode: null, resData: null });
    const alertsManagerRef = use(AlertsContext);

    const [selectedValuePos, setSelectedValuePos] = useState<Choice | null>(() => {
        if (props.categoryToEdit && props.categoryToEdit.position != null) {
            return { label: String(props.categoryToEdit.position), id: props.categoryToEdit.position };
        }
        return null;
    });
    
    const [selectedValueVis, setSelectedValueVis] = useState<Choice | null>(() => {
        const visibility = props.categoryToEdit?.visibility;
        if (visibility) {
            return posibleRanks.find(r => r.label === visibility) || null;
        }
        return null;
    });

    // Who may create topics and posts; null: everyone who can read the category.
    const [selectedPostRole, setSelectedPostRole] = useState<Choice | null>(() =>
        posibleRanks.find(r => r.label === props.categoryToEdit?.postRole) || null);

    const possibleCategories = useMemo<Choice[]>(() => {
        return (props.aviableCategories || []).map((element) => ({
            label: element.category,
            id: element.id,
        }));
    }, [props.aviableCategories]);

    const validationSchema = yup.object({
        Name: yup
            .string()
            .required("Du musst dem Ding schon einen Namen geben")
            .min(4, "Name muss min. 3 Zeichen haben")
            .max(35, "Name darf max. 35 Zeichen haben"),
    });

    const { register, handleSubmit: handleFormSubmit, reset, watch, formState: { errors, isSubmitting } } = useForm<CategoryFormValues>({
        resolver: yupResolver(validationSchema),
        defaultValues: {
            Name: props.categoryToEdit ? props.categoryToEdit.category : '',
        }
    });
    const categoryName = watch("Name") || "";

    // Reset name if categoryToEdit changes
    useEffect(() => {
        reset({
            Name: props.categoryToEdit ? props.categoryToEdit.category : '',
        });
        if (props.categoryToEdit && props.categoryToEdit.position != null) {
            setSelectedValuePos({ label: String(props.categoryToEdit.position), id: props.categoryToEdit.position });
        } else {
            setSelectedValuePos(null);
        }
        const visibility = props.categoryToEdit?.visibility;
        if (visibility) {
            setSelectedValueVis(posibleRanks.find(r => r.label === visibility) || null);
        } else {
            setSelectedValueVis(null);
        }
        setSelectedPostRole(posibleRanks.find(r => r.label === props.categoryToEdit?.postRole) || null);
    }, [props.categoryToEdit, reset]);

    async function saveCategoryToDB(vals: CategoryFormValues) {
        const isEdit = !!props.categoryToEdit;
        const url = '/forum/category';
        const data: { id?: number; category: string; position: number | null; visibility: string; postRole: string } = {
            category: vals.Name,
            position: selectedValuePos ? selectedValuePos.id : null,
            visibility: selectedValueVis ? selectedValueVis.label : 'Besucher',
            // Empty: everyone who can read the category may post.
            postRole: selectedPostRole ? selectedPostRole.label : '',
        };
        if (isEdit) {
            data.id = props.categoryToEdit!.id;
        }
        const method = isEdit ? 'post' : 'put';

        try {
            const response = await api({
                method,
                url,
                data
            });

            setState({ resCode: response.status, resData: "" });
            alertsManagerRef.current?.showAlert('success', isEdit ? 'Kategorie erfolgreich aktualisiert' : 'Kategorie: ' + vals.Name + ' Erfolgreich erstellt');

            props.callback();
            props.onAddCategory();
            reset({ Name: '' });
            setSelectedValuePos(null);
            setSelectedValueVis(null);
        } catch (error) {
            console.log(getErrorData(error));
            const resCode = getErrorStatus(error) ?? 500;
            let resData: string;

            if (resCode === 401) {
                resData = "Nicht angemeldet!";
            } else if (resCode === 403 || resCode === 406) {
                resData = extractErrorMessage(error) || "Du bist für diese Aktion nicht berechtigt!";
            } else if (resCode === 429) {
                resData = "Zu viele Anfragen — bitte warte einen Moment.";
                alertsManagerRef.current?.showAlert('warning', resData);
            } else {
                resData = extractErrorMessage(error) || "Ein Fehler ist aufgetreten.";
            }

            setState({ resCode, resData });
        }
    }

    const onSubmit = async (data: CategoryFormValues) => {
        await saveCategoryToDB(data);
    };

    const { resCode, resData } = state;

    return (
        <div ref={ref} tabIndex={-1}>
            <Container className="Form-Container" sx={style}>
                <Typography sx={{ marginBottom: 5 }}>
                    {props.categoryToEdit ? 'Kategorie editieren' : 'Neue Kategorie hinzufügen'}
                </Typography>
                <form onSubmit={handleFormSubmit(onSubmit)} className="Form">
                    <TextField
                        variant="outlined"
                        label="Name der Kategorie"
                        error={!!errors.Name}
                        helperText={errors.Name ? `${errors.Name.message} (${categoryName.length}/35)` : `${categoryName.length}/35`}
                        slotProps={{ htmlInput: { maxLength: 35 } }}
                        {...register("Name")}
                        sx={{ mb: 3, width: '100%' }}
                    />
                    
                    {possibleCategories.length ? (
                        <Autocomplete
                            options={possibleCategories}
                            getOptionLabel={(option) => (option ? option.label : "")}
                            isOptionEqualToValue={(option, value) => option.label === value.label}
                            onChange={(_event, newValue) => setSelectedValuePos(newValue)}
                            value={selectedValuePos || null}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    name="Position"
                                    sx={{
                                        color: red,
                                        marginTop: 3,
                                        mb: 3
                                    }}
                                    label="Reihenfolge"
                                    variant="outlined"
                                />
                            )}
                        />
                    ) : null}

                    <Autocomplete
                        options={posibleRanks}
                        getOptionLabel={(option) => option.label}
                        isOptionEqualToValue={(option, value) => option.label === value.label}
                        onChange={(_event, newValue) => setSelectedValueVis(newValue)}
                        value={selectedValueVis || null}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                name="Visibility"
                                sx={{
                                    color: red,
                                    marginTop: 3,
                                    mb: 3
                                }}
                                label="Sichtbarkeit"
                                variant="outlined"
                            />
                        )}
                    />

                    <Autocomplete
                        options={posibleRanks}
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
                        {!!resData && resCode !== null && resCode > 200 ? (
                            <Alert severity="error" style={{ whiteSpace: "pre-wrap" }}>{resData}</Alert>
                        ) : null}
                    </Stack>
                </Box>
            </Container>
        </div>
    );
};

const posibleRanks: Choice[] = [
    { label: 'Besucher', id: 1 },
    { label: 'Frischling', id: 2 },
    { label: 'Mitglied', id: 3 },
    { label: 'Vorstand', id: 4 }
];

export default AddCategory;
