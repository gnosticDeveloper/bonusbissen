package studio.gnosticdeveloper.bonusbissen.service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import studio.gnosticdeveloper.bonusbissen.dto.response.BusinessResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.CityOption;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpenStatusResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.OpeningPeriodResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.PagedResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.RewardResponse;
import studio.gnosticdeveloper.bonusbissen.dto.response.StorefrontDiscoverResponse;
import studio.gnosticdeveloper.bonusbissen.entity.OpeningPeriod;
import studio.gnosticdeveloper.bonusbissen.entity.Organization;
import studio.gnosticdeveloper.bonusbissen.entity.PointProgram;
import studio.gnosticdeveloper.bonusbissen.entity.Storefront;
import studio.gnosticdeveloper.bonusbissen.exception.NotFoundException;
import studio.gnosticdeveloper.bonusbissen.repository.PointTransactionRepository;
import studio.gnosticdeveloper.bonusbissen.repository.RewardRepository;
import studio.gnosticdeveloper.bonusbissen.repository.StorefrontRepository;
import studio.gnosticdeveloper.bonusbissen.storage.DeliveryVariant;
import studio.gnosticdeveloper.bonusbissen.storage.StorageService;

/** Public "negocios cerca" feed: active storefronts, each with its latest rewards. */
@Service
public class DiscoveryService {

    private static final String DEFAULT_COLOR = "#232027";
    private static final String DEFAULT_POINT_LABEL = "puntos";
    private static final int MAX_REWARDS_PER_CARD = 3;

    private final StorefrontRepository storefrontRepository;
    private final RewardRepository rewardRepository;
    private final PointTransactionRepository pointTransactionRepository;
    private final RewardResponseMapper rewardResponseMapper;
    private final StorageService storageService;
    private final SubscriptionGuard subscriptionGuard;
    private final OpenStatusService openStatusService;

    public DiscoveryService(
        StorefrontRepository storefrontRepository,
        RewardRepository rewardRepository,
        PointTransactionRepository pointTransactionRepository,
        RewardResponseMapper rewardResponseMapper,
        StorageService storageService,
        SubscriptionGuard subscriptionGuard,
        OpenStatusService openStatusService
    ) {
        this.storefrontRepository = storefrontRepository;
        this.rewardRepository = rewardRepository;
        this.pointTransactionRepository = pointTransactionRepository;
        this.rewardResponseMapper = rewardResponseMapper;
        this.storageService = storageService;
        this.subscriptionGuard = subscriptionGuard;
        this.openStatusService = openStatusService;
    }

    @Transactional(readOnly = true)
    public PagedResponse<BusinessResponse> discover(String city, UUID viewerUserId, Pageable pageable) {
        String cityFilter = city == null || city.isBlank() ? null : city.trim();
        Page<Storefront> storefronts = storefrontRepository.findDiscoverable(cityFilter, pageable);
        // One batch for the whole page, not a few queries per card.
        Map<UUID, OpenStatusResponse> statuses = openStatusService.statusOf(storefronts.getContent());
        Page<BusinessResponse> page = storefronts.map(storefront -> toBusiness(storefront, viewerUserId, statuses.get(storefront.getId())));
        return PagedResponse.from(page);
    }

    @Transactional(readOnly = true)
    public BusinessResponse discoverBusinessById(UUID storefrontId, UUID viewerUserId) {
        BusinessResponse business = storefrontRepository
            .findById(storefrontId)
            .map(storefront -> {
                subscriptionGuard.requireAvailableToCustomers(storefront.getOrganization().getId());
                OpenStatusResponse status = openStatusService.statusOf(List.of(storefront)).get(storefront.getId());
                return toBusiness(storefront, viewerUserId, status);
            })
            .orElseThrow(() ->
                new NotFoundException(
                    "No se pudo encontrar la sucursal con ID " + storefrontId + ".",
                    "No pudimos encontrar la sucursal seleccionada."
                )
            );
        return business;
    }

    @Transactional(readOnly = true)
    public List<CityOption> cities() {
        return storefrontRepository
            .findDistinctActiveCities()
            .stream()
            .map(name -> new CityOption(name, name))
            .toList();
    }

    @Transactional(readOnly = true)
    public StorefrontDiscoverResponse getStorefrontBasicInfoById(UUID id) {
        return storefrontRepository
            .getBasicInfoById(id)
            .map(info -> {
                subscriptionGuard.requireAvailableToCustomers(info.getOrgId());
                return info;
            })
            .map(info -> new StorefrontDiscoverResponse(
                info.getId(), info.getName(), info.getOrgName(), info.getColor(), info.getIconUrl(), info.getPointLabel(),
                imageUrl(info.getOrgLogoPath(), DeliveryVariant.THUMBNAIL),
                imageUrl(info.getOrgBannerPath(), DeliveryVariant.CARD)
            ))
            .orElseThrow(() ->
                new NotFoundException("No se pudo encontrar la sucursal con ID " + id + ".", "No pudimos encontrar la sucursal seleccionada.")
            );
    }

    private BusinessResponse toBusiness(Storefront storefront, UUID viewerUserId, OpenStatusResponse openStatus) {
        PointProgram program = storefront.getPointProgram();
        Organization organization = storefront.getOrganization();

        String pointLabel = DEFAULT_POINT_LABEL;
        int points = 0;
        List<RewardResponse> rewards = List.of();

        if (program != null) {
            if (program.getUnitLabel() != null && !program.getUnitLabel().isBlank()) {
                pointLabel = program.getUnitLabel();
            }
            if (viewerUserId != null) {
                points = pointTransactionRepository.calculateBalance(viewerUserId, program.getId());
            }

            // I've not encounter a scenario where we need to send the cheapest rewards here. Using the latest seems ok to me.
            rewards = rewardRepository
                .findByActiveTrue(null, null, program.getId(), PageRequest.of(0, MAX_REWARDS_PER_CARD))
                .map(rewardResponseMapper::toResponse)
                .getContent();
        }

        return new BusinessResponse(
            storefront.getId(),
            storefront.getName(),
            organization.getName(),
            storefront.getCategory(),
            storefront.getDescription(),
            storefront.getColor() != null ? storefront.getColor() : DEFAULT_COLOR,
            storefront.getIconPath(),
            pointLabel,
            points,
            rewards,
            new BusinessResponse.Address(storefront.getAddress(), storefront.getCity(), storefront.getProvince()),
            imageUrl(organization.getLogoPath(), DeliveryVariant.THUMBNAIL),
            imageUrl(organization.getBannerPath(), DeliveryVariant.CARD),
            storefront.getHours().stream()
                .sorted(Comparator.comparingInt(OpeningPeriod::getDayOfWeek).thenComparing(OpeningPeriod::getOpensAt))
                .map(OpeningPeriodResponse::from)
                .toList(),
            openStatus != null ? openStatus : OpenStatusResponse.UNKNOWN
        );
    }

    private String imageUrl(String path, DeliveryVariant variant) {
        return path == null ? null : storageService.resolveUrl(path, variant);
    }
}
